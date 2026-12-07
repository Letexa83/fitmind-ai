import {
  partitionTodayWorkoutEntries,
  sortTodayWorkoutEntries,
  type TodayWorkoutEntry,
} from '@/features/today/today-workout-entries';
import { resolveUserFacingWorkoutStatus } from '@/features/workout/resolve-user-facing-status';
import { WORKOUT_STATUS_COLOR } from '@/theme/workout-status';

describe('пользовательский статус тренировки', () => {
  test('сессия на паузе важнее календарного IN_PROGRESS', () => {
    expect(
      resolveUserFacingWorkoutStatus({
        scheduleStatus: 'IN_PROGRESS',
        sessionStatus: 'PAUSED',
      }),
    ).toBe('PAUSED');
  });

  test('без сессии берётся календарный статус', () => {
    expect(
      resolveUserFacingWorkoutStatus({
        scheduleStatus: 'PARTIALLY_COMPLETED',
        sessionStatus: null,
      }),
    ).toBe('PARTIALLY_COMPLETED');
  });

  test('свободная без календаря мапится из сессии', () => {
    expect(
      resolveUserFacingWorkoutStatus({
        sessionStatus: 'COMPLETED',
      }),
    ).toBe('COMPLETED');
  });

  test('цвета статусов централизованы и различимы', () => {
    const colors = Object.values(WORKOUT_STATUS_COLOR);
    expect(new Set(colors).size).toBe(colors.length);
    expect(WORKOUT_STATUS_COLOR.PAUSED).toBe('#F59E0B');
    expect(WORKOUT_STATUS_COLOR.PLANNED).toBe('#94A3B8');
    expect(WORKOUT_STATUS_COLOR.IN_PROGRESS).toBe('#3B82F6');
    expect(WORKOUT_STATUS_COLOR.PARTIALLY_COMPLETED).toBe('#FBBF24');
    expect(WORKOUT_STATUS_COLOR.COMPLETED).toBe('#22C55E');
    expect(WORKOUT_STATUS_COLOR.ABANDONED).toBe('#FB923C');
    expect(WORKOUT_STATUS_COLOR.CANCELLED).toBe('#F87171');
    expect(WORKOUT_STATUS_COLOR.MISSED).toBe('#64748B');
  });
});

function entry(
  key: string,
  userStatus: TodayWorkoutEntry['userStatus'],
): TodayWorkoutEntry {
  return {
    kind: 'free',
    key,
    userStatus,
    metrics: null,
    session: {
      id: key,
      scheduledWorkoutId: null,
      programId: null,
      programVersionId: null,
      planningCycleId: null,
      workoutTemplateId: null,
      logicalTemplateId: null,
      title: key,
      source: 'FREE',
      status:
        userStatus === 'PAUSED'
          ? 'PAUSED'
          : userStatus === 'IN_PROGRESS'
            ? 'IN_PROGRESS'
            : userStatus === 'PARTIALLY_COMPLETED'
              ? 'PARTIALLY_COMPLETED'
              : userStatus === 'ABANDONED'
                ? 'ABANDONED'
                : 'COMPLETED',
      planSnapshot: {
        schemaVersion: 1,
        capturedAt: '2026-12-07T10:00:00.000Z',
        programId: null,
        programName: null,
        programVersionId: null,
        programVersionNumber: null,
        planningCycleId: null,
        planningCycleNumber: null,
        workoutTemplateId: null,
        logicalTemplateId: null,
        templateName: null,
        scheduledWorkoutId: null,
        scheduledLocalDate: null,
        items: [],
      },
      localDate: '2026-12-07',
      timezone: 'Europe/Moscow',
      startedAt: `2026-12-07T1${key.length}:00:00.000Z`,
      endedAt: null,
      durationSeconds: null,
      pauseDurationSeconds: 0,
      overallDifficulty: null,
      comments: null,
      earlyEndReason: null,
      sequenceAdvanced: false,
      createdAt: '2026-12-07T10:00:00.000Z',
      updatedAt: '2026-12-07T10:00:00.000Z',
    },
  };
}

describe('сортировка и раздел закрытых на Сегодня', () => {
  test('порядок в общем списке; в основном только PLANNED/IN_PROGRESS/PAUSED', () => {
    const entries = [
      entry('c', 'COMPLETED'),
      entry('i', 'IN_PROGRESS'),
      entry('a', 'PAUSED'),
      entry('part', 'PARTIALLY_COMPLETED'),
      entry('ab', 'ABANDONED'),
      entry('p', 'PLANNED'),
      entry('m', 'MISSED'),
      entry('x', 'CANCELLED'),
    ];

    const sorted = sortTodayWorkoutEntries(entries).map((item) => item.key);
    expect(sorted).toEqual(['i', 'a', 'p', 'part', 'ab', 'm', 'x', 'c']);

    const { main, closed } = partitionTodayWorkoutEntries(entries);
    expect(main.map((item) => item.key)).toEqual(['i', 'a', 'p']);
    expect(closed.map((item) => item.key)).toEqual(['part', 'ab', 'm', 'x', 'c']);
  });
});
