import type { SQLiteDatabase } from 'expo-sqlite';

import {
  deleteCardioIntervalsBySession,
} from '@/database/repositories/cardio-intervals-repository';
import {
  deleteCardioSession,
  getCardioSessionByWorkoutItem,
} from '@/database/repositories/cardio-sessions-repository';
import { detachRestTimersFromStrengthSet } from '@/database/repositories/rest-timers-repository';
import {
  deleteStrengthSet,
  listStrengthSetsByWorkoutItem,
} from '@/database/repositories/strength-sets-repository';
import {
  clearActiveWorkoutItemPreference,
  getActiveWorkoutItemPreference,
} from '@/features/workout/active-item-preference';
import {
  deleteWorkoutItem,
  getWorkoutItem,
  listWorkoutItemsBySession,
} from '@/database/repositories/workout-items-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import type { WorkoutItem } from '@/domain/workout/schemas';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

/**
 * Можно ли убрать упражнение из сессии целиком.
 * - REPLACED нельзя (сначала удалите замену).
 * - PLANNED cardio — не факт, не блокирует.
 * - С CONFIRMED фактом тоже можно: результат уйдёт только из этой сессии
 *   (программа и календарь не меняются); UI показывает усиленное предупреждение.
 */
export function canHardRemoveWorkoutItem(input: {
  addSource: WorkoutItem['addSource'];
  itemStatus: WorkoutItem['status'];
  hasConfirmedStrength: boolean;
  hasConfirmedCardio: boolean;
}): boolean {
  void input.addSource;
  void input.hasConfirmedStrength;
  void input.hasConfirmedCardio;
  return input.itemStatus !== 'REPLACED';
}

export function removeWorkoutItemWarning(input: {
  addSource: WorkoutItem['addSource'];
  hasConfirmedStrength: boolean;
  hasConfirmedCardio: boolean;
  exerciseName: string;
}): { title: string; message: string } {
  const hasFact = input.hasConfirmedStrength || input.hasConfirmedCardio;
  if (hasFact) {
    const sourceHint =
      input.addSource === 'ADDED'
        ? 'добавлено вручную'
        : input.addSource === 'REPLACEMENT'
          ? 'является заменой'
          : 'из плана';
    return {
      title: 'Удалить вместе с результатом?',
      message: `«${input.exerciseName}» ${sourceHint}. Подтверждённый результат этого блока будет удалён из тренировки. Программа и календарь не изменятся.`,
    };
  }
  return {
    title: 'Удалить упражнение?',
    message: `«${input.exerciseName}» будет убрано из этой тренировки. Черновая кардиосессия без подтверждения не считается результатом.`,
  };
}

/**
 * Удаляет упражнение из открытой сессии.
 * PLANNED cardio удаляется вместе с item (это не подтверждённый факт).
 * Не изменяет программу и календарь.
 */
export async function removeWorkoutItemFromSession(
  db: SQLiteDatabase,
  input: { workoutItemId: string; now?: string },
): Promise<{ sessionId: string; removedItemId: string }> {
  const now = input.now ?? nowIsoUtc();
  const item = await getWorkoutItem(db, input.workoutItemId);
  if (!item) {
    throw new Error('Упражнение сессии не найдено.');
  }
  const session = await getWorkoutSession(db, item.workoutSessionId);
  if (!session || (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED')) {
    throw new Error('Удалять упражнения можно только в незавершённой тренировке.');
  }

  const sets = await listStrengthSetsByWorkoutItem(db, item.id);
  const cardio = await getCardioSessionByWorkoutItem(db, item.id);
  const hasConfirmedStrength = sets.some((set) => set.status === 'CONFIRMED');
  const hasConfirmedCardio = cardio?.status === 'CONFIRMED';

  if (
    !canHardRemoveWorkoutItem({
      addSource: item.addSource,
      itemStatus: item.status,
      hasConfirmedStrength,
      hasConfirmedCardio,
    })
  ) {
    throw new Error(
      'Это упражнение уже заменено. Удалите сначала заменяющий блок.',
    );
  }

  const siblings = await listWorkoutItemsBySession(db, session.id);
  const dependent = siblings.find((row) => row.replacesItemId === item.id);
  if (dependent) {
    throw new Error(
      'От этого упражнения зависит замена. Удалите сначала заменяющий блок.',
    );
  }

  const preferred = await getActiveWorkoutItemPreference(db, session.id);

  await db.withTransactionAsync(async () => {
    for (const set of sets) {
      await detachRestTimersFromStrengthSet(db, set.id);
      await deleteStrengthSet(db, set.id);
    }

    // PLANNED и CONFIRMED — удаляем кардиосессию и интервалы вместе с item.
    if (cardio) {
      await deleteCardioIntervalsBySession(db, cardio.id);
      await deleteCardioSession(db, cardio.id);
    }

    await deleteWorkoutItem(db, item.id);

    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: session.id,
      eventType: 'MANUAL_EDIT',
      occurredAt: now,
      payloadJson: JSON.stringify({
        action: 'ITEM_REMOVED',
        workoutItemId: item.id,
        exerciseId: item.exerciseId,
        loadKind: item.loadKind,
        addSource: item.addSource,
        exerciseNameSnapshot: item.exerciseNameSnapshot,
        hadConfirmedCardio: hasConfirmedCardio,
        hadConfirmedStrength: hasConfirmedStrength,
        cardioWasPlannedOnly: Boolean(cardio) && cardio?.status === 'PLANNED',
      }),
      comment: null,
      createdAt: now,
    });

    if (preferred === item.id) {
      await clearActiveWorkoutItemPreference(db, session.id, now);
    }
  });

  return { sessionId: session.id, removedItemId: item.id };
}
