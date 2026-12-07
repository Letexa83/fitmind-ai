import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getWorkoutItem,
  updateWorkoutItem,
} from '@/database/repositories/workout-items-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import type { RestPolicy } from '@/domain/workout/rest-policy';
import { writeSessionRestOverrideJson } from '@/features/workout/resolve-rest-settings';
import { nowIsoUtc } from '@/utils/datetime';

/**
 * Переопределение отдыха только для текущего упражнения сессии.
 * Не меняет программу, справочник и plan_snapshot.
 */
export async function setSessionRestOverrideForItem(
  db: SQLiteDatabase,
  input: {
    workoutItemId: string;
    policy: RestPolicy | null;
    now?: string;
  },
): Promise<void> {
  const now = input.now ?? nowIsoUtc();
  const item = await getWorkoutItem(db, input.workoutItemId);
  if (!item) {
    throw new Error('Упражнение сессии не найдено.');
  }
  const session = await getWorkoutSession(db, item.workoutSessionId);
  if (!session || (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED')) {
    throw new Error('Менять отдых можно только в незавершённой тренировке.');
  }

  await updateWorkoutItem(db, {
    ...item,
    actualParamsJson: writeSessionRestOverrideJson(item.actualParamsJson, input.policy),
    updatedAt: now,
  });
}
