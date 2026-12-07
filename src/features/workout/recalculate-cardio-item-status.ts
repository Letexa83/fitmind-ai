import type { SQLiteDatabase } from 'expo-sqlite';

import { getCardioSessionByWorkoutItem } from '@/database/repositories/cardio-sessions-repository';
import {
  getWorkoutItem,
  updateWorkoutItem,
} from '@/database/repositories/workout-items-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import { cardioActualParamsSchema } from '@/domain/workout/cardio-params';
import {
  buildCardioCompletionProgress,
  resolveCardioItemCompletionStatus,
} from '@/domain/workout/cardio-completion';
import type { WorkoutItem } from '@/domain/workout/schemas';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

/**
 * Безопасный пересчёт COMPLETED/PARTIAL для кардио-item по последнему CONFIRMED факту.
 * Не трогает plan_snapshot, id и историю фактов — только производный статус item + событие.
 */
export async function recalculateCardioItemCompletionStatus(
  db: SQLiteDatabase,
  workoutItemId: string,
  now = nowIsoUtc(),
): Promise<WorkoutItem | null> {
  const item = await getWorkoutItem(db, workoutItemId);
  if (!item) {
    return null;
  }
  if (
    item.loadKind !== 'swimming' &&
    item.loadKind !== 'bike' &&
    item.loadKind !== 'treadmill'
  ) {
    return item;
  }
  if (item.status === 'SKIPPED' || item.status === 'REPLACED') {
    return item;
  }

  const cardio = await getCardioSessionByWorkoutItem(db, item.id);
  if (!cardio || cardio.status !== 'CONFIRMED') {
    return item;
  }

  const actual = cardioActualParamsSchema.parse(JSON.parse(cardio.actualParamsJson));
  const nextStatus = resolveCardioItemCompletionStatus({
    addSource: item.addSource,
    planParamsJson: item.planParamsJson,
    actual,
  });
  if (item.status === nextStatus) {
    return item;
  }

  // Пересчёт только для рабочих/завершённых статусов с фактом.
  if (
    item.status !== 'NOT_STARTED' &&
    item.status !== 'IN_PROGRESS' &&
    item.status !== 'PARTIAL' &&
    item.status !== 'COMPLETED'
  ) {
    return item;
  }

  const progress = buildCardioCompletionProgress({
    planParamsJson: item.planParamsJson,
    actual,
  });

  const updated = await updateWorkoutItem(db, {
    ...item,
    status: nextStatus,
    updatedAt: now,
  });

  await appendWorkoutSessionEvent(db, {
    id: createId(),
    workoutSessionId: item.workoutSessionId,
    eventType: 'MANUAL_EDIT',
    occurredAt: now,
    payloadJson: JSON.stringify({
      kind: 'cardio_status_recalculated',
      workoutItemId: item.id,
      previousStatus: item.status,
      status: nextStatus,
      cardioSessionId: cardio.id,
      completionPercent: progress.completionPercent,
      durationDeviationSeconds: progress.durationDeviationSeconds,
      primaryMetric: progress.primaryMetric,
    }),
    comment: null,
    createdAt: now,
  });

  return updated;
}
