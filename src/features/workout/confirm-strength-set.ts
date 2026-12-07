import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getStrengthSet,
  updateStrengthSet,
} from '@/database/repositories/strength-sets-repository';
import {
  getWorkoutItem,
  updateWorkoutItem,
} from '@/database/repositories/workout-items-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import type { StrengthSet } from '@/domain/workout/schemas';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

/**
 * Минимальное подтверждение подхода для 4.1 (автосохранение + восстановление).
 * Предложенные FROM_PLAN значения становятся CONFIRMED только здесь.
 */
export async function confirmStrengthSet(
  db: SQLiteDatabase,
  input: {
    strengthSetId: string;
    actualWeightKg: number | null;
    actualReps: number;
    now?: string;
  },
): Promise<StrengthSet> {
  const now = input.now ?? nowIsoUtc();
  const set = await getStrengthSet(db, input.strengthSetId);
  if (!set) {
    throw new Error('Подход не найден.');
  }
  if (set.status === 'CONFIRMED') {
    throw new Error('Подход уже сохранён. Для правки используйте редактирование (итерация 4.2+).');
  }

  const item = await getWorkoutItem(db, set.workoutItemId);
  if (!item) {
    throw new Error('Упражнение сессии не найдено.');
  }
  const session = await getWorkoutSession(db, item.workoutSessionId);
  if (!session || (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED')) {
    throw new Error('Подход можно сохранить только в незавершённой тренировке.');
  }
  if (input.actualReps < 0) {
    throw new Error('Количество повторений не может быть отрицательным.');
  }

  let updated = set;
  await db.withTransactionAsync(async () => {
    updated = await updateStrengthSet(db, {
      ...set,
      actualWeightKg: input.actualWeightKg,
      actualReps: input.actualReps,
      weightOrigin: 'CONFIRMED',
      repsOrigin: 'CONFIRMED',
      status: 'CONFIRMED',
      performedAt: now,
      updatedAt: now,
    });

    if (item.status === 'NOT_STARTED' || item.status === 'IN_PROGRESS') {
      await updateWorkoutItem(db, {
        ...item,
        status: 'IN_PROGRESS',
        updatedAt: now,
      });
    }

    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: session.id,
      eventType: 'SET_CONFIRMED',
      occurredAt: now,
      payloadJson: JSON.stringify({
        strengthSetId: set.id,
        workoutItemId: item.id,
        actualWeightKg: input.actualWeightKg,
        actualReps: input.actualReps,
      }),
      comment: null,
      createdAt: now,
    });
  });

  return updated;
}
