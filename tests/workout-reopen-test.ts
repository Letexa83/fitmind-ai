import {
  assertCanReopenWorkoutSession,
  canTransitionWorkoutSession,
  computeActiveDurationSeconds,
  computeReopenInactiveSeconds,
  resolveCompletionStatus,
} from '@/domain/workout/lifecycle';

describe('возобновление фактической тренировки', () => {
  test('разрешены переходы COMPLETED/PARTIAL/ABANDONED → IN_PROGRESS', () => {
    expect(canTransitionWorkoutSession('COMPLETED', 'IN_PROGRESS')).toBe(true);
    expect(canTransitionWorkoutSession('PARTIALLY_COMPLETED', 'IN_PROGRESS')).toBe(true);
    expect(canTransitionWorkoutSession('ABANDONED', 'IN_PROGRESS')).toBe(true);
    expect(canTransitionWorkoutSession('DISCARDED', 'IN_PROGRESS')).toBe(false);
  });

  test('запрет DISCARDED и исторической даты', () => {
    expect(() =>
      assertCanReopenWorkoutSession({
        status: 'DISCARDED',
        localDate: '2026-12-07',
        today: '2026-12-07',
        hasOtherOpenSession: false,
      }),
    ).toThrow(/аннулирован/i);

    expect(() =>
      assertCanReopenWorkoutSession({
        status: 'COMPLETED',
        localDate: '2026-12-01',
        today: '2026-12-07',
        hasOtherOpenSession: false,
      }),
    ).toThrow(/текущей даты/i);
  });

  test('запрет при другой открытой сессии', () => {
    expect(() =>
      assertCanReopenWorkoutSession({
        status: 'COMPLETED',
        localDate: '2026-12-07',
        today: '2026-12-07',
        hasOtherOpenSession: true,
      }),
    ).toThrow(/другую незавершённую/i);
  });

  test('простой между завершением и reopen не входит в активную длительность', () => {
    const inactive = computeReopenInactiveSeconds(
      '2026-12-07T10:00:00.000Z',
      '2026-12-07T11:00:00.000Z',
    );
    expect(inactive).toBe(3600);

    const active = computeActiveDurationSeconds({
      startedAt: '2026-12-07T09:00:00.000Z',
      endedAt: '2026-12-07T12:00:00.000Z',
      pauseDurationSeconds: 3600,
    });
    // wall 3ч − 1ч простоя = 2ч
    expect(active).toBe(7200);
  });

  test('свободная с фактом завершается COMPLETED, пустая — ошибка', () => {
    expect(
      resolveCompletionStatus({
        source: 'FREE',
        hasConfirmedResults: true,
        plannedItemCount: 0,
        completedPlannedCount: 0,
        partialOrSkippedPlannedCount: 0,
      }),
    ).toBe('COMPLETED');

    expect(() =>
      resolveCompletionStatus({
        source: 'FREE',
        hasConfirmedResults: false,
        plannedItemCount: 0,
        completedPlannedCount: 0,
        partialOrSkippedPlannedCount: 0,
      }),
    ).toThrow(/без фактических результатов/i);
  });

  test('повторный переход COMPLETED→IN_PROGRESS допустим в FSM, двойной COMPLETED нет', () => {
    expect(canTransitionWorkoutSession('COMPLETED', 'IN_PROGRESS')).toBe(true);
    expect(canTransitionWorkoutSession('COMPLETED', 'COMPLETED')).toBe(false);
  });
});
