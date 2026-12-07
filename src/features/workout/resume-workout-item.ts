import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getWorkoutItem,
  updateWorkoutItem,
} from '@/database/repositories/workout-items-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import type { WorkoutItem } from '@/domain/workout/schemas';
import { setActiveWorkoutItemPreference } from '@/features/workout/active-item-preference';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

/**
 * Явное возобновление упражнения (COMPLETED / PARTIAL / SKIPPED).
 * Не создаёт новый workout_item; сохраняет подходы и plan_snapshot сессии.
 */
export async function resumeWorkoutItem(
  db: SQLiteDatabase,
  workoutItemId: string,
  now = nowIsoUtc(),
): Promise<WorkoutItem> {
  const item = await getWorkoutItem(db, workoutItemId);
  if (!item) {
    throw new Error('Упражнение сессии не найдено.');
  }
  const session = await getWorkoutSession(db, item.workoutSessionId);
  if (!session || (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED')) {
    throw new Error('Возобновить упражнение можно только в незавершённой тренировке.');
  }
  if (item.status === 'REPLACED') {
    throw new Error('Заменённое упражнение нельзя возобновить. Откройте заменяющее.');
  }
  if (item.status === 'NOT_STARTED' || item.status === 'IN_PROGRESS') {
    await setActiveWorkoutItemPreference(db, session.id, item.id, now);
    return item;
  }
  if (
    item.status !== 'COMPLETED' &&
    item.status !== 'PARTIAL' &&
    item.status !== 'SKIPPED'
  ) {
    throw new Error('Это упражнение нельзя возобновить.');
  }

  let updated = item;
  await db.withTransactionAsync(async () => {
    updated = await updateWorkoutItem(db, {
      ...item,
      status: 'IN_PROGRESS',
      updatedAt: now,
    });
    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: session.id,
      eventType: 'MANUAL_EDIT',
      occurredAt: now,
      payloadJson: JSON.stringify({
        kind: 'item_resumed',
        workoutItemId: item.id,
        previousStatus: item.status,
      }),
      comment: null,
      createdAt: now,
    });
    await setActiveWorkoutItemPreference(db, session.id, item.id, now);
  });

  return updated;
}
