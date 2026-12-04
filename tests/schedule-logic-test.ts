import { fixedScheduleOccurrenceKey, manualScheduleOccurrenceKey } from '@/domain/schedule/occurrence-key';
import {
  planFixedHorizonSlots,
  resolvePlanningHorizonDays,
  shouldGenerateFixedHorizon,
  type HorizonTemplate,
} from '@/features/schedule/horizon-plan';
import {
  addLocalMonths,
  listMonthGridLocalDates,
  startOfMonth,
} from '@/features/schedule/local-dates';
import { selectWorkoutsToMarkMissed } from '@/features/schedule/missed-selection';
import { nextRescheduleState } from '@/features/schedule/reschedule-state';
import { floatingTemplateIndex } from '@/features/schedule/schedule-floating';
import { computeWeekScheduleCounts } from '@/features/schedule/week-stats';
import { programVersionReadinessError } from '@/features/programs/program-readiness';

function testId(index: number): string {
  return `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

const programId = testId(1);
const logicalTemplateId = testId(2);
const template: HorizonTemplate = {
  id: testId(3),
  logicalTemplateId,
  programVersionId: testId(4),
  weekdays: [2],
};

describe('расписание этапа 3', () => {
  test('ключ слота строится из программы, дня и исходной даты', () => {
    expect(fixedScheduleOccurrenceKey(programId, logicalTemplateId, '2026-12-08')).toBe(
      `fixed:${programId}:${logicalTemplateId}:2026-12-08`,
    );
    expect(fixedScheduleOccurrenceKey(programId, logicalTemplateId, '2026-12-08')).not.toBe(
      fixedScheduleOccurrenceKey(programId, logicalTemplateId, '2026-12-15'),
    );
  });

  test('горизонт: дни программы важнее недель цикла, иначе 28', () => {
    expect(resolvePlanningHorizonDays({ cycleLengthWeeks: null })).toBe(28);
    expect(resolvePlanningHorizonDays({ cycleLengthWeeks: 4 })).toBe(28);
    expect(resolvePlanningHorizonDays({ cycleLengthWeeks: 1 })).toBe(7);
    expect(resolvePlanningHorizonDays({ durationDays: 30, cycleLengthWeeks: 4 })).toBe(30);
    expect(resolvePlanningHorizonDays({ durationDays: null, cycleLengthWeeks: 2 })).toBe(14);
  });

  test('повторный расчёт горизонта не предлагает уже существующие слоты', () => {
    const input = {
      programId,
      today: '2026-12-04',
      horizonDays: 14,
      startDate: null,
      templates: [template],
      existingOccurrenceKeys: new Set<string>(),
    };
    const first = planFixedHorizonSlots(input);
    expect(first.map((slot) => slot.originalLocalDate)).toEqual(['2026-12-08', '2026-12-15']);

    const existing = new Set(
      first.map((slot) =>
        fixedScheduleOccurrenceKey(programId, slot.logicalTemplateId, slot.originalLocalDate),
      ),
    );
    expect(planFixedHorizonSlots({ ...input, existingOccurrenceKeys: existing })).toEqual([]);
  });

  test('отменённый или пропущенный ключ не создаётся заново и дата до старта пропускается', () => {
    const cancelledKey = fixedScheduleOccurrenceKey(programId, logicalTemplateId, '2026-12-08');
    const slots = planFixedHorizonSlots({
      programId,
      today: '2026-12-04',
      horizonDays: 14,
      startDate: '2026-12-10',
      templates: [template],
      existingOccurrenceKeys: new Set([cancelledKey]),
    });

    expect(slots.map((slot) => slot.originalLocalDate)).toEqual(['2026-12-15']);
    expect(shouldGenerateFixedHorizon({
      scheduleMode: 'floating',
      isActive: true,
      isArchived: false,
    })).toBe(false);
  });

  test('в пропуск попадают только прошлые запланированные тренировки', () => {
    const selected = selectWorkoutsToMarkMissed(
      [
        { id: 'past-planned', status: 'PLANNED', localDate: '2026-12-03' },
        { id: 'today', status: 'PLANNED', localDate: '2026-12-04' },
        { id: 'future', status: 'PLANNED', localDate: '2026-12-05' },
        { id: 'cancelled', status: 'CANCELLED', localDate: '2026-12-01' },
        { id: 'missed', status: 'MISSED', localDate: '2026-11-30' },
        { id: 'done', status: 'COMPLETED', localDate: '2026-12-02' },
      ],
      '2026-12-04',
    );

    expect(selected.map((workout) => workout.id)).toEqual(['past-planned']);
  });

  test('перенос меняет текущую дату и сохраняет исходную', () => {
    expect(nextRescheduleState({ originalLocalDate: '2026-12-08' }, '2026-12-10')).toEqual({
      localDate: '2026-12-10',
      originalLocalDate: '2026-12-08',
      isRescheduled: true,
    });
    expect(
      fixedScheduleOccurrenceKey(programId, logicalTemplateId, '2026-12-08'),
    ).toBe(fixedScheduleOccurrenceKey(programId, logicalTemplateId, '2026-12-08'));
  });

  test('недельные счётчики не выдумывают выполненный объём', () => {
    expect(
      computeWeekScheduleCounts([
        { status: 'PLANNED', isRescheduled: true },
        { status: 'COMPLETED', isRescheduled: false },
        { status: 'CANCELLED', isRescheduled: false },
        { status: 'MISSED', isRescheduled: false },
        { status: 'IN_PROGRESS', isRescheduled: false },
        { status: 'EXCLUDED_FROM_PLAN', isRescheduled: false },
      ]),
    ).toEqual({
      planned: 1,
      cancelled: 1,
      missed: 1,
      rescheduled: 1,
    });
  });

  test('административное исключение не считается отменой', () => {
    expect(
      computeWeekScheduleCounts([
        { status: 'EXCLUDED_FROM_PLAN', isRescheduled: false },
        { status: 'EXCLUDED_FROM_PLAN', isRescheduled: true },
      ]),
    ).toEqual({
      planned: 0,
      cancelled: 0,
      missed: 0,
      rescheduled: 0,
    });
  });

  test('активация требует день, а фиксированный график — дни недели', () => {
    expect(programVersionReadinessError({ scheduleMode: 'fixed_weekly' }, [])).toBe(
      'Нужен хотя бы один тренировочный день.',
    );
    expect(
      programVersionReadinessError({ scheduleMode: 'fixed_weekly' }, [{ weekdays: [] }]),
    ).toBe('Для графика по дням недели укажите хотя бы один день у каждой тренировки.');
    expect(
      programVersionReadinessError({ scheduleMode: 'floating' }, [{ weekdays: [] }]),
    ).toBeNull();
  });

  test('плавающая очередь циклически выбирает день по позиции', () => {
    expect(floatingTemplateIndex(0, 4)).toBe(0);
    expect(floatingTemplateIndex(3, 4)).toBe(3);
    expect(floatingTemplateIndex(4, 4)).toBe(0);
    expect(floatingTemplateIndex(5, 4)).toBe(1);
    expect(() => floatingTemplateIndex(0, 0)).toThrow();
  });

  test('ручной слот имеет уникальный ключ по id тренировки', () => {
    const workoutId = testId(9);
    expect(manualScheduleOccurrenceKey(workoutId)).toBe(`manual:${workoutId}`);
  });

  test('месячная сетка начинается с начала недели и включает соседние дни', () => {
    expect(startOfMonth('2026-12-04')).toBe('2026-12-01');
    expect(addLocalMonths('2026-12-01', 1)).toBe('2027-01-01');
    const grid = listMonthGridLocalDates('2026-12-04', 'monday');
    expect(grid[0]).toBe('2026-11-30');
    expect(grid[grid.length - 1]).toBe('2027-01-03');
    expect(grid).toHaveLength(35);
  });
});
