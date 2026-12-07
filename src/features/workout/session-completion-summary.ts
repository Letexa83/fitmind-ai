import type { SQLiteDatabase } from 'expo-sqlite';

import { listWorkoutItemsBySession } from '@/database/repositories/workout-items-repository';
import {
  countConfirmedResults,
  getWorkoutSession,
} from '@/database/repositories/workout-sessions-repository';
import type { SessionCompletionSummary } from '@/features/workout/complete-session';
import { loadSessionCardMetrics } from '@/features/workout/session-card-metrics';

export async function buildSessionCompletionSummary(
  db: SQLiteDatabase,
  sessionId: string,
): Promise<SessionCompletionSummary> {
  const session = await getWorkoutSession(db, sessionId);
  if (!session) {
    throw new Error('Тренировка не найдена.');
  }
  const items = await listWorkoutItemsBySession(db, sessionId);
  const confirmedResults = await countConfirmedResults(db, sessionId);
  const completedItems = items.filter((item) => item.status === 'COMPLETED').length;
  const partialItems = items.filter((item) => item.status === 'PARTIAL').length;
  const remainingItems = items.filter(
    (item) =>
      item.status === 'NOT_STARTED' ||
      item.status === 'IN_PROGRESS' ||
      item.status === 'PARTIAL',
  ).length;

  const planned = items.filter((item) => item.addSource === 'FROM_PLAN');
  const unfinishedPlanned = planned.filter((item) => item.status !== 'COMPLETED').length;
  // FREE / MANUAL без исходного плана: справочные цели не делают PARTIAL.
  const noPlanSource = session.source === 'FREE' || session.source === 'MANUAL';
  const canCompleteFully =
    confirmedResults > 0 && (noPlanSource || unfinishedPlanned === 0);
  const canCompletePartially =
    confirmedResults > 0 && !noPlanSource && unfinishedPlanned > 0;

  const metrics = await loadSessionCardMetrics(db, session);

  return {
    confirmedResults,
    completedItems,
    partialItems,
    remainingItems,
    totalItems: items.length,
    canCompleteFully,
    canCompletePartially,
    isEmpty: confirmedResults === 0,
    swimDistanceMeters: metrics.swimDistanceMeters,
    swimDurationSeconds: metrics.swimDurationSeconds,
    bikeDistanceMeters: metrics.bikeDistanceMeters,
    bikeDurationSeconds: metrics.bikeDurationSeconds,
    treadmillDistanceMeters: metrics.treadmillDistanceMeters,
    treadmillDurationSeconds: metrics.treadmillDurationSeconds,
    confirmedStrengthSets: metrics.confirmedStrengthSets,
  };
}
