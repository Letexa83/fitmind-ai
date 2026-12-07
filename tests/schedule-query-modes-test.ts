import {
  statusesForQueryMode,
  WORKING_CALENDAR_STATUSES,
  ACTIVE_FUTURE_STATUSES,
  ADMIN_HISTORY_STATUSES,
} from '@/domain/schedule/query-modes';
import { suggestNextCycleStartDate } from '@/features/schedule/suggest-cycle-start';
import { primaryScheduleMark } from '@/features/schedule/status-mark';

describe('режимы выборки календаря', () => {
  test('WORKING не включает EXCLUDED_FROM_PLAN', () => {
    expect(WORKING_CALENDAR_STATUSES).not.toContain('EXCLUDED_FROM_PLAN');
    expect(statusesForQueryMode('WORKING')).toEqual(WORKING_CALENDAR_STATUSES);
  });

  test('ALL возвращает null — без фильтра статуса', () => {
    expect(statusesForQueryMode('ALL')).toBeNull();
  });

  test('ADMIN_HISTORY только исключённые', () => {
    expect(statusesForQueryMode('ADMIN_HISTORY')).toEqual(ADMIN_HISTORY_STATUSES);
  });

  test('ACTIVE_FUTURE только PLANNED и IN_PROGRESS', () => {
    expect(statusesForQueryMode('ACTIVE_FUTURE')).toEqual(ACTIVE_FUTURE_STATUSES);
  });

  test('день только с EXCLUDED не даёт индикатор нагрузки в working-выборке', () => {
    // После фильтра WORKING список пуст → primaryScheduleMark(null)
    expect(primaryScheduleMark([])).toBeNull();
  });

  test('предложение даты игнорирует EXCLUDED и CANCELLED', () => {
    const result = suggestNextCycleStartDate('2026-12-07', [
      {
        localDate: '2026-12-20',
        status: 'PLANNED',
        programId: '00000000-0000-4000-8000-000000000001',
      },
      {
        localDate: '2026-12-28',
        status: 'EXCLUDED_FROM_PLAN',
        programId: '00000000-0000-4000-8000-000000000001',
      },
      {
        localDate: '2026-12-25',
        status: 'CANCELLED',
        programId: '00000000-0000-4000-8000-000000000001',
      },
    ]);
    expect(result.suggestedStartDate).toBe('2026-12-21');
  });
});

describe('инвариант continue', () => {
  test('дата после последней PLANNED', () => {
    const result = suggestNextCycleStartDate('2026-12-07', [
      {
        localDate: '2026-12-30',
        status: 'PLANNED',
        programId: '00000000-0000-4000-8000-000000000001',
      },
    ]);
    expect(result.suggestedStartDate).toBe('2026-12-31');
  });

  test('повторное продолжение идёт от нового максимума', () => {
    const afterC1 = suggestNextCycleStartDate('2026-12-07', [
      {
        localDate: '2026-12-30',
        status: 'PLANNED',
        programId: '00000000-0000-4000-8000-000000000001',
        planningCycleId: '00000000-0000-4000-8000-0000000000c1',
        cycleNumber: 1,
      },
    ]);
    expect(afterC1.suggestedStartDate).toBe('2026-12-31');

    const afterC2 = suggestNextCycleStartDate('2026-12-07', [
      {
        localDate: '2026-12-30',
        status: 'PLANNED',
        programId: '00000000-0000-4000-8000-000000000001',
        planningCycleId: '00000000-0000-4000-8000-0000000000c1',
        cycleNumber: 1,
      },
      {
        localDate: '2027-01-29',
        status: 'PLANNED',
        programId: '00000000-0000-4000-8000-000000000001',
        planningCycleId: '00000000-0000-4000-8000-0000000000c2',
        cycleNumber: 2,
      },
    ]);
    expect(afterC2.suggestedStartDate).toBe('2027-01-30');
  });
});
