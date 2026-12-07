import type { SQLiteDatabase } from 'expo-sqlite';

import { getCardioSessionByWorkoutItem } from '@/database/repositories/cardio-sessions-repository';
import { listStrengthSetsByWorkoutItem } from '@/database/repositories/strength-sets-repository';
import {
  getWorkoutItem,
  updateWorkoutItem,
} from '@/database/repositories/workout-items-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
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
 * Явное завершение упражнения.
 * Не отмечает невыполненные подходы как выполненные.
 * Для кардио: CONFIRMED факт обязателен; COMPLETED/PARTIAL — по соответствию плану.
 * Повторный вызов после правки факта пересчитывает статус (в т.ч. с COMPLETED → PARTIAL и обратно).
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
  if (item.status === 'SKIPPED' || item.status === 'REPLACED') {
    return item;
  }

  const session = await getWorkoutSession(db, item.workoutSessionId);
  if (!session || (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED')) {
    throw new Error('Завершить упражнение можно только в незавершённой тренировке.');
  }

  let nextStatus: 'COMPLETED' | 'PARTIAL' = 'PARTIAL';
  let payload: Record<string, unknown> = {
    kind: 'item_completed',
    workoutItemId: item.id,
  };

  if (item.loadKind === 'strength') {
    if (item.status === 'COMPLETED') {
      return item;
    }
    const sets = await listStrengthSetsByWorkoutItem(db, item.id);
    const working = sets.filter((set) => set.setType === 'WORKING');
    const confirmedWorking = working.filter((set) => set.status === 'CONFIRMED');

    if (confirmedWorking.length === 0 && working.length > 0) {
      throw new Error(
        'Нет подтверждённых подходов. Подтвердите результат или пропустите упражнение позже.',
      );
    }

    let freeForm = false;
    let plannedWorkingTarget: number | null = null;
    try {
      const plan = JSON.parse(item.planParamsJson) as {
        freeForm?: boolean;
        sets?: number;
      };
      freeForm = plan.freeForm === true || item.addSource === 'ADDED';
      if (
        !freeForm &&
        typeof plan.sets === 'number' &&
        Number.isInteger(plan.sets) &&
        plan.sets > 0
      ) {
        plannedWorkingTarget = plan.sets;
      }
    } catch {
      freeForm = item.addSource === 'ADDED';
    }

    if (freeForm) {
      // Без фиктивного знаменателя: достаточно подтверждённого факта.
      nextStatus = confirmedWorking.length > 0 ? 'COMPLETED' : 'PARTIAL';
    } else if (plannedWorkingTarget != null) {
      nextStatus =
        confirmedWorking.length >= plannedWorkingTarget ? 'COMPLETED' : 'PARTIAL';
    } else {
      nextStatus =
        working.length > 0 && confirmedWorking.length >= working.length
          ? 'COMPLETED'
          : 'PARTIAL';
    }
    payload = {
      ...payload,
      status: nextStatus,
      confirmedWorking: confirmedWorking.length,
      plannedWorking: plannedWorkingTarget ?? working.length,
      freeForm,
    };
  } else if (item.loadKind === 'swimming' || item.loadKind === 'bike' || item.loadKind === 'treadmill') {
    const cardio = await getCardioSessionByWorkoutItem(db, item.id);
    if (!cardio || cardio.status !== 'CONFIRMED') {
      throw new Error(
        'Нет подтверждённого кардиорезультата. Сохраните факт или пропустите упражнение.',
      );
    }
    const actual = cardioActualParamsSchema.parse(JSON.parse(cardio.actualParamsJson));
    nextStatus = resolveCardioItemCompletionStatus({
      addSource: item.addSource,
      planParamsJson: item.planParamsJson,
      actual,
    });
    const progress = buildCardioCompletionProgress({
      planParamsJson: item.planParamsJson,
      actual,
    });
    payload = {
      ...payload,
      status: nextStatus,
      previousStatus: item.status,
      cardioSessionId: cardio.id,
      loadKind: item.loadKind,
      completionPercent: progress.completionPercent,
      durationDeviationSeconds: progress.durationDeviationSeconds,
      primaryMetric: progress.primaryMetric,
      actualDistanceMeters: progress.actualDistanceMeters,
      planDistanceMeters: progress.planDistanceMeters,
    };
  } else {
    throw new Error('Неизвестный тип упражнения.');
  }

  if (item.status === nextStatus) {
    return item;
  }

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
      payloadJson: JSON.stringify(payload),
      comment: null,
      createdAt: now,
    });
  });

  return updated;
}
