import {
  entriesForLocalDate,
  freeWorkoutSubtitle,
  userStatusesForDayIndicator,
  type CalendarWorkoutEntry,
} from '@/features/calendar/load-calendar-entries';
import { primaryDayActivityMark } from '@/features/schedule/status-mark';
import type { WorkoutSession } from '@/domain/workout/schemas';

function freeEntry(
  partial: Partial<CalendarWorkoutEntry> &
    Pick<Extract<CalendarWorkoutEntry, { kind: 'free' }>, 'key' | 'displayLocalDate' | 'userStatus'>,
): CalendarWorkoutEntry {
  const session = {
    id: partial.key,
    scheduledWorkoutId: null,
    programId: null,
    programVersionId: null,
    planningCycleId: null,
    workoutTemplateId: null,
    logicalTemplateId: null,
    title: 'Свободная',
    source: 'FREE',
    status: 'COMPLETED',
    planSnapshot: {
      schemaVersion: 1,
      title: 'Свободная',
      source: 'FREE',
      capturedAt: '2026-12-07T10:00:00.000Z',
      programName: null,
      templateName: null,
      scheduledWorkoutId: null,
      scheduledLocalDate: null,
      items: [],
    },
    localDate: partial.displayLocalDate,
    timezone: 'Europe/Moscow',
    startedAt: '2026-12-07T10:00:00.000Z',
    endedAt: '2026-12-07T11:00:00.000Z',
    durationSeconds: 3600,
    pauseDurationSeconds: 0,
    overallDifficulty: null,
    comments: null,
    earlyEndReason: null,
    sequenceAdvanced: false,
    createdAt: '2026-12-07T10:00:00.000Z',
    updatedAt: '2026-12-07T11:00:00.000Z',
  } as unknown as WorkoutSession;

  return {
    kind: 'free',
    key: partial.key,
    session,
    userStatus: partial.userStatus,
    metrics: null,
    displayLocalDate: partial.displayLocalDate,
    linkedPlanDate: partial.linkedPlanDate,
  };
}

describe('индикаторы и фильтры записей календаря', () => {
  test('день только со свободной тренировкой даёт индикатор', () => {
    const mark = primaryDayActivityMark(['COMPLETED']);
    expect(mark).not.toBeNull();
    expect(mark?.userStatus).toBe('COMPLETED');
    expect(mark?.color).toBe('#22C55E');
  });

  test('несколько статусов: приоритет активной, счётчик +N', () => {
    const mark = primaryDayActivityMark(['COMPLETED', 'IN_PROGRESS', 'PLANNED']);
    expect(mark?.userStatus).toBe('IN_PROGRESS');
    expect(mark?.shortLabel).toContain('+');
  });

  test('entriesForLocalDate отбирает по displayLocalDate', () => {
    const entries = [
      freeEntry({
        key: 'a',
        displayLocalDate: '2026-12-07',
        userStatus: 'COMPLETED',
      }),
      freeEntry({
        key: 'b',
        displayLocalDate: '2026-12-08',
        userStatus: 'PAUSED',
      }),
    ];
    expect(entriesForLocalDate(entries, '2026-12-07').map((e) => e.key)).toEqual(['a']);
  });

  test('подпись свободной и связанного факта', () => {
    expect(freeWorkoutSubtitle({})).toBe('Вне программы');
    expect(freeWorkoutSubtitle({ linkedPlanDate: '2026-12-01' })).toBe(
      'Факт · план на 2026-12-01',
    );
  });

  test('индикатор учитывает все карточки дня', () => {
    const statuses = userStatusesForDayIndicator([
      freeEntry({
        key: 'f1',
        displayLocalDate: '2026-12-07',
        userStatus: 'COMPLETED',
      }),
      freeEntry({
        key: 'f2',
        displayLocalDate: '2026-12-07',
        userStatus: 'PARTIALLY_COMPLETED',
      }),
    ]);
    expect(statuses).toEqual(['COMPLETED', 'PARTIALLY_COMPLETED']);
    expect(primaryDayActivityMark(statuses)?.shortLabel).toContain('+1');
  });
});
