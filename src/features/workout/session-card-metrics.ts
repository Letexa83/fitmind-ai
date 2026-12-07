import type { SQLiteDatabase } from 'expo-sqlite';

import { listWorkoutItemsBySession } from '@/database/repositories/workout-items-repository';
import { countConfirmedResults } from '@/database/repositories/workout-sessions-repository';
import type { WorkoutSession } from '@/domain/workout/schemas';
import { computeActiveDurationSeconds, isOpenWorkoutSessionStatus } from '@/domain/workout/lifecycle';
import { nowIsoUtc } from '@/utils/datetime';

export type SessionCardMetrics = {
  durationSeconds: number;
  completedExerciseCount: number;
  confirmedSetCount: number;
  /** Только при наличии плановых упражнений; для свободной без плана — null. */
  plannedExerciseCount: number | null;
  plannedCompletedCount: number | null;
};

export async function loadSessionCardMetrics(
  db: SQLiteDatabase,
  session: WorkoutSession,
  nowIso = nowIsoUtc(),
): Promise<SessionCardMetrics> {
  const items = await listWorkoutItemsBySession(db, session.id);
  const confirmedSetCount = await countConfirmedResults(db, session.id);
  const completedExerciseCount = items.filter(
    (item) => item.status === 'COMPLETED' || item.status === 'PARTIAL',
  ).length;

  const planned = items.filter((item) => item.addSource === 'FROM_PLAN');
  const hasPlan = planned.length > 0;
  const plannedCompletedCount = hasPlan
    ? planned.filter((item) => item.status === 'COMPLETED').length
    : null;

  const durationSeconds = isOpenWorkoutSessionStatus(session.status)
    ? computeActiveDurationSeconds({
        startedAt: session.startedAt,
        endedAt: nowIso,
        pauseDurationSeconds: session.pauseDurationSeconds,
      })
    : (session.durationSeconds ?? 0);

  return {
    durationSeconds,
    completedExerciseCount,
    confirmedSetCount,
    plannedExerciseCount: hasPlan ? planned.length : null,
    plannedCompletedCount,
  };
}
