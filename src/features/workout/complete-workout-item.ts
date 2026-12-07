import type { SQLiteDatabase } from 'expo-sqlite';

import { listStrengthSetsByWorkoutItem } from '@/database/repositories/strength-sets-repository';
import {
  getWorkoutItem,
  updateWorkoutItem,
} from '@/database/repositories/workout-items-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import type { WorkoutItem } from '@/domain/workout/schemas';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

/**
 * Минимальное завершение упражнения (4.1).
 * Не отмечает невыполненные подходы как выполненные.
 * Не меняет другие элементы сессии.
 */
export async function completeWorkoutItem(
  db: SQLiteDatabase,
  workoutItemId: string,
  now = nowIsoUtc(),
): Promise<WorkoutItem> {
  const item = await getWorkoutItem(db, workoutItemId);
  if (!item) {
    throw new Error('Упражнение сессии не найдено.');
  }
  if (item.status === 'COMPLETED' || item.status === 'SKIPPED' || item.status === 'REPLACED') {
    return item;
  }

  const session = await getWorkoutSession(db, item.workoutSessionId);
  if (!session || (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED')) {
    throw new Error('Завершить упражнение можно только в незавершённой тренировке.');
  }

  const sets = await listStrengthSetsByWorkoutItem(db, item.id);
  const working = sets.filter((set) => set.setType === 'WORKING');
  const confirmedWorking = working.filter((set) => set.status === 'CONFIRMED');

  if (item.loadKind === 'strength' && confirmedWorking.length === 0 && working.length > 0) {
    throw new Error('Нет подтверждённых подходов. Подтвердите результат или пропустите упражнение позже.');
  }

  const nextStatus =
    working.length > 0 && confirmedWorking.length >= working.length ? 'COMPLETED' : 'PARTIAL';

  let updated = item;
  await db.withTransactionAsync(async () => {
    updated = await updateWorkoutItem(db, {
      ...item,
      status: nextStatus,
      updatedAt: now,
    });
    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: session.id,
      eventType: 'MANUAL_EDIT',
      occurredAt: now,
      payloadJson: JSON.stringify({
        kind: 'item_completed',
        workoutItemId: item.id,
        status: nextStatus,
        confirmedWorking: confirmedWorking.length,
        plannedWorking: working.length,
      }),
      comment: null,
      createdAt: now,
    });
  });

  return updated;
}
