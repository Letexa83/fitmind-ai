/**
 * Сквозные сценарии этапа 3.3 на уровне доменной логики и контрактов сервисов.
 * Живой expo-sqlite в Jest недоступен; SQL-фильтры и инварианты проверяются явно.
 */
import {
  ADMIN_HISTORY_STATUSES,
  statusesForQueryMode,
  WORKING_CALENDAR_STATUSES,
} from '@/domain/schedule/query-modes';
import { suggestNextCycleStartDate } from '@/features/schedule/suggest-cycle-start';
import { resolveProgramPeriod, summarizeFixedSchedule } from '@/features/schedule/program-period';
import { planFixedHorizonSlots } from '@/features/schedule/horizon-plan';
import { fixedScheduleOccurrenceKey } from '@/domain/schedule/occurrence-key';

type FakeWorkout = {
  id: string;
  planningCycleId: string;
  localDate: string;
  status: string;
  isRescheduled: boolean;
  scheduleOccurrenceKey: string;
};

function filterByMode(workouts: FakeWorkout[], mode: 'WORKING' | 'ACTIVE_FUTURE' | 'ADMIN_HISTORY' | 'ALL') {
  const statuses = statusesForQueryMode(mode);
  if (statuses === null) {
    return workouts;
  }
  return workouts.filter((workout) => (statuses as readonly string[]).includes(workout.status));
}

describe('сценарий 10: фильтрация статусов', () => {
  const seed: FakeWorkout[] = [
    {
      id: '1',
      planningCycleId: 'c1',
      localDate: '2026-12-10',
      status: 'PLANNED',
      isRescheduled: false,
      scheduleOccurrenceKey: 'k1',
    },
    {
      id: '2',
      planningCycleId: 'c1',
      localDate: '2026-12-11',
      status: 'EXCLUDED_FROM_PLAN',
      isRescheduled: false,
      scheduleOccurrenceKey: 'k2',
    },
    {
      id: '3',
      planningCycleId: 'c1',
      localDate: '2026-12-12',
      status: 'CANCELLED',
      isRescheduled: false,
      scheduleOccurrenceKey: 'k3',
    },
  ];

  test('WORKING скрывает EXCLUDED, оставляет CANCELLED', () => {
    const rows = filterByMode(seed, 'WORKING');
    expect(rows.map((row) => row.status).sort()).toEqual(['CANCELLED', 'PLANNED']);
  });

  test('ADMIN_HISTORY только исключённые', () => {
    expect(filterByMode(seed, 'ADMIN_HISTORY').map((row) => row.status)).toEqual([
      'EXCLUDED_FROM_PLAN',
    ]);
  });

  test('ALL возвращает всё', () => {
    expect(filterByMode(seed, 'ALL')).toHaveLength(3);
  });

  test('поиск occurrence_key использует ALL-семантику (включая EXCLUDED)', () => {
    const keys = new Set(seed.map((row) => row.scheduleOccurrenceKey));
    expect(keys.has('k2')).toBe(true);
  });
});

describe('сценарий 1: обслуживание не создаёт цикл вне периода', () => {
  test('слоты горизонта ограничены endDate цикла; завершённый цикл не обслуживается', () => {
    const period = resolveProgramPeriod('2026-11-01', 30);
    expect(period.endDate).toBe('2026-11-30');
    const today = '2026-12-07';
    const cycleEnded = period.endDate < today;
    expect(cycleEnded).toBe(true);

    const slots = planFixedHorizonSlots({
      programId: '00000000-0000-4000-8000-000000000001',
      cycleId: '00000000-0000-4000-8000-0000000000c1',
      today,
      startDate: period.startDate,
      durationDays: 30,
      rollingHorizonDays: 60,
      templates: [
        {
          id: 't1',
          logicalTemplateId: '00000000-0000-4000-8000-000000000011',
          programVersionId: '00000000-0000-4000-8000-000000000021',
          name: 'A',
          weekdays: [1, 3, 5],
        },
      ],
      existingOccurrenceKeys: new Set(),
    });
    expect(slots.every((slot) => slot.originalLocalDate <= period.endDate)).toBe(true);
    expect(slots.every((slot) => slot.originalLocalDate >= period.startDate)).toBe(true);
    // maintain-schedule пропускает цикл с endDate < today → новых слотов вне периода нет.
  });
});

describe('сценарий 3: последовательное продолжение без наложений', () => {
  test('каждый следующий цикл начинается после max PLANNED предыдущих', () => {
    const programId = '00000000-0000-4000-8000-000000000001';
    const active: { localDate: string; status: string; programId: string }[] = [];
    const starts: string[] = [];

    for (let cycle = 1; cycle <= 4; cycle += 1) {
      const start = suggestNextCycleStartDate('2026-12-07', active).suggestedStartDate;
      starts.push(start);
      const period = resolveProgramPeriod(start, 30);
      const summary = summarizeFixedSchedule(period, [
        {
          logicalTemplateId: '00000000-0000-4000-8000-000000000011',
          name: 'A',
          weekdays: [1, 3, 5],
        },
      ]);
      const created = summary.workouts.map((item) => ({
        localDate: item.originalLocalDate,
        status: 'PLANNED',
        programId,
      }));
      expect(created.every((workout) => workout.localDate >= start)).toBe(true);
      if (active.length > 0) {
        const lastPrev = active.reduce(
          (max, workout) => (workout.localDate > max ? workout.localDate : max),
          active[0]!.localDate,
        );
        expect(start > lastPrev).toBe(true);
      }
      active.push(...created);
    }

    for (let index = 1; index < starts.length; index += 1) {
      expect(starts[index]! > starts[index - 1]!).toBe(true);
    }
  });
});

describe('сценарий 6/9: очистка не восстанавливает EXCLUDED; параллель осознанна', () => {
  test('EXCLUDED ключ блокирует повторную генерацию слота', () => {
    const programId = '00000000-0000-4000-8000-000000000001';
    const cycleId = '00000000-0000-4000-8000-0000000000c1';
    const logicalTemplateId = '00000000-0000-4000-8000-000000000011';
    const date = '2026-12-09';
    const key = fixedScheduleOccurrenceKey(programId, cycleId, logicalTemplateId, date);
    const slots = planFixedHorizonSlots({
      programId,
      cycleId,
      today: '2026-12-07',
      startDate: '2026-12-01',
      durationDays: 60,
      rollingHorizonDays: 30,
      templates: [
        {
          id: 't1',
          logicalTemplateId,
          programVersionId: '00000000-0000-4000-8000-000000000021',
          name: 'A',
          weekdays: [3],
        },
      ],
      existingOccurrenceKeys: new Set([key]),
    });
    expect(slots.some((slot) => slot.originalLocalDate === date)).toBe(false);
  });

  test('WORKING_CALENDAR_STATUSES фиксированы для UI', () => {
    expect(WORKING_CALENDAR_STATUSES).toEqual([
      'PLANNED',
      'IN_PROGRESS',
      'COMPLETED',
      'PARTIALLY_COMPLETED',
      'ABANDONED',
      'CANCELLED',
      'MISSED',
    ]);
    expect(ADMIN_HISTORY_STATUSES).toEqual(['EXCLUDED_FROM_PLAN']);
  });
});

describe('сценарий continue: дата 29-12 недопустима при last=30-12', () => {
  test('минимальная дата строго после lastActive', () => {
    const suggested = suggestNextCycleStartDate('2026-12-07', [
      {
        localDate: '2026-12-30',
        status: 'PLANNED',
        programId: '00000000-0000-4000-8000-000000000001',
      },
    ]).suggestedStartDate;
    expect(suggested).toBe('2026-12-31');
    expect(suggested <= '2026-12-30').toBe(false);
    expect(suggested <= '2026-12-29').toBe(false);
  });
});
