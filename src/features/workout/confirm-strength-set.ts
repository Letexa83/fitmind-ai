import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getStrengthSet,
  listStrengthSetsByWorkoutItem,
  updateStrengthSet,
} from '@/database/repositories/strength-sets-repository';
import {
  getWorkoutItem,
  updateWorkoutItem,
} from '@/database/repositories/workout-items-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import type { StrengthSet } from '@/domain/workout/schemas';
import { encodeRir, type RirSelection } from '@/domain/workout/rir';
import type { SubjectiveEffort } from '@/domain/workout/subjective-effort';
import { planLoadParamsSchema } from '@/domain/programs/load-params';
import { resolveRestForWorkoutItem } from '@/features/workout/resolve-rest-settings';
import { startRestTimer } from '@/features/workout/rest-timer';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

/**
 * Подтверждение подхода с автосохранением в SQLite.
 * Опционально запускает таймер отдыха (после успешной записи).
 */
export async function confirmStrengthSet(
  db: SQLiteDatabase,
  input: {
    strengthSetId: string;
    actualWeightKg: number | null;
    actualReps: number;
    rirSelection?: RirSelection;
    subjectiveEffort?: SubjectiveEffort | null;
    comment?: string | null;
    side?: StrengthSet['side'];
    startRestTimer?: boolean;
    now?: string;
  },
): Promise<{ set: StrengthSet; restTimerStarted: boolean }> {
  const now = input.now ?? nowIsoUtc();
  const set = await getStrengthSet(db, input.strengthSetId);
  if (!set) {
    throw new Error('Подход не найден.');
  }
  if (set.status === 'CONFIRMED') {
    throw new Error('Подход уже сохранён. Для правки используйте явное редактирование.');
  }

  const item = await getWorkoutItem(db, set.workoutItemId);
  if (!item) {
    throw new Error('Упражнение сессии не найдено.');
  }
  const session = await getWorkoutSession(db, item.workoutSessionId);
  if (!session || (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED')) {
    throw new Error('Подход можно сохранить только в незавершённой тренировке.');
  }
  if (!Number.isInteger(input.actualReps) || input.actualReps < 1) {
    throw new Error('Укажите положительное целое число повторений.');
  }
  if (input.actualWeightKg !== null) {
    if (!Number.isFinite(input.actualWeightKg) || input.actualWeightKg < 0) {
      throw new Error('Вес должен быть числом не меньше нуля.');
    }
  } else if (
    set.weightAccountingMode !== 'BODYWEIGHT' &&
    set.weightAccountingMode !== 'COUNTERWEIGHT'
  ) {
    throw new Error('Укажите вес подхода.');
  }

  const rir = encodeRir(input.rirSelection ?? 'none');
  let updated = set;
  let restTimerStarted = false;

  await db.withTransactionAsync(async () => {
    updated = await updateStrengthSet(db, {
      ...set,
      actualWeightKg: input.actualWeightKg,
      actualReps: input.actualReps,
      weightOrigin: 'CONFIRMED',
      repsOrigin: 'CONFIRMED',
      status: 'CONFIRMED',
      performedAt: now,
      rir: rir.rir,
      rirIsFourPlus: rir.rirIsFourPlus,
      subjectiveEffort:
        input.subjectiveEffort !== undefined ? input.subjectiveEffort : set.subjectiveEffort,
      comment: input.comment !== undefined ? input.comment : set.comment,
      side: input.side !== undefined ? input.side : set.side,
      updatedAt: now,
    });

    if (item.status === 'NOT_STARTED' || item.status === 'IN_PROGRESS' || item.status === 'COMPLETED' || item.status === 'PARTIAL') {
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
        setType: set.setType,
      }),
      comment: null,
      createdAt: now,
    });
  });

  // Следующий подход пользователь добавляет явно («+ Подход»), без автосоздания.

  // Автозапуск только после успешного confirm; не при правке факта (отдельный сервис).
  // MANUAL / историческое внесение — без автозапуска таймера отдыха.
  if (
    input.startRestTimer !== false &&
    session.status === 'IN_PROGRESS' &&
    session.source !== 'MANUAL'
  ) {
    const sets = await listStrengthSetsByWorkoutItem(db, item.id);
    const working = sets.filter((row) => row.setType === 'WORKING');
    const plannedWorking = (() => {
      try {
        const parsed = planLoadParamsSchema.parse(JSON.parse(item.planParamsJson));
        return parsed.kind === 'strength' ? parsed.sets : 0;
      } catch {
        return 0;
      }
    })();
    const confirmedWorking = working.filter((row) => row.status === 'CONFIRMED').length;
    // Только ровно последний плановый (не доп. подходы сверх плана).
    const isLastPlannedWorkingSet =
      set.setType === 'WORKING' &&
      plannedWorking > 0 &&
      confirmedWorking === plannedWorking;

    const resolved = await resolveRestForWorkoutItem(db, {
      session,
      item,
      setType: set.setType,
      isLastPlannedWorkingSet,
    });

    if (resolved.autoStart) {
      await startRestTimer(db, {
        sessionId: session.id,
        durationMs: Math.max(15, resolved.durationSeconds) * 1000,
        strengthSetId: updated.id,
        now,
      });
      restTimerStarted = true;
    }
  }

  return { set: updated, restTimerStarted };
}
