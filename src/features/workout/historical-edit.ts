import type { SQLiteDatabase } from 'expo-sqlite';

import { listScheduleEvents } from '@/database/repositories/schedule-events-repository';
import {
  deleteStrengthSet,
  getStrengthSet,
  insertStrengthSet,
  listStrengthSetsByWorkoutItem,
  shiftStrengthSetIndexesAfterDelete,
  updateStrengthSet,
} from '@/database/repositories/strength-sets-repository';
import {
  getWorkoutItem,
  listWorkoutItemsBySession,
  updateWorkoutItem,
} from '@/database/repositories/workout-items-repository';
import {
  countConfirmedResults,
  findOpenWorkoutSession,
  getWorkoutSession,
  updateWorkoutSession,
} from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import {
  getScheduledWorkout,
  updateScheduledWorkout,
} from '@/database/repositories/scheduled-workouts-repository';
import type { StrengthSetType } from '@/domain/workout/constants';
import { resolveCompletionStatus } from '@/domain/workout/lifecycle';
import type { StrengthSet, WorkoutSession } from '@/domain/workout/schemas';
import { allocateNextSetIndex } from '@/domain/workout/set-index';
import { encodeRir, type RirSelection } from '@/domain/workout/rir';
import type { SubjectiveEffort } from '@/domain/workout/subjective-effort';
import { appendScheduleEvent } from '@/features/schedule/event-draft';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

const TERMINAL = new Set(['COMPLETED', 'PARTIALLY_COMPLETED', 'ABANDONED']);

export async function assertHistoricalEditAllowed(
  db: SQLiteDatabase,
  sessionId: string,
): Promise<WorkoutSession> {
  const session = await getWorkoutSession(db, sessionId);
  if (!session) {
    throw new Error('Тренировка не найдена.');
  }
  if (!TERMINAL.has(session.status)) {
    throw new Error('Историческое редактирование доступно только для завершённых тренировок.');
  }
  const open = await findOpenWorkoutSession(db);
  if (open) {
    throw new Error(
      `Сначала завершите текущую тренировку «${open.title}», затем правьте прошлые результаты.`,
    );
  }
  return session;
}

async function appendHistoryEditEvent(
  db: SQLiteDatabase,
  input: {
    sessionId: string;
    entityId: string;
    entityKind: string;
    changedFields: string[];
    previousValues: Record<string, unknown>;
    nextValues: Record<string, unknown>;
    reason?: string | null;
    now: string;
  },
): Promise<void> {
  await appendWorkoutSessionEvent(db, {
    id: createId(),
    workoutSessionId: input.sessionId,
    eventType: 'MANUAL_EDIT',
    occurredAt: input.now,
    payloadJson: JSON.stringify({
      kind: 'HISTORY_EDITED',
      entityKind: input.entityKind,
      entityId: input.entityId,
      changedFields: input.changedFields,
      previousValues: input.previousValues,
      nextValues: input.nextValues,
      reason: input.reason ?? null,
    }),
    comment: input.reason ?? null,
    createdAt: input.now,
  });
}

/**
 * Пересчёт статуса сессии и связанного календаря после исторической правки.
 * Не продвигает floating и не меняет endedAt / localDate / sequenceAdvanced.
 */
export async function recalculateTerminalSessionAfterHistoricalEdit(
  db: SQLiteDatabase,
  sessionId: string,
  now = nowIsoUtc(),
): Promise<WorkoutSession> {
  const session = await assertHistoricalEditAllowed(db, sessionId);
  const confirmed = await countConfirmedResults(db, sessionId);
  if (confirmed === 0) {
    throw new Error('После правки не осталось подтверждённых результатов.');
  }

  const items = await listWorkoutItemsBySession(db, sessionId);
  const planned = items.filter((item) => item.addSource === 'FROM_PLAN');
  const completedPlanned = planned.filter((item) => item.status === 'COMPLETED').length;
  const partialOrSkipped = planned.filter(
    (item) =>
      item.status === 'PARTIAL' ||
      item.status === 'SKIPPED' ||
      item.status === 'NOT_STARTED' ||
      item.status === 'IN_PROGRESS',
  ).length;

  const nextStatus = resolveCompletionStatus({
    source: session.source,
    hasConfirmedResults: confirmed > 0,
    plannedItemCount: planned.length,
    completedPlannedCount: completedPlanned,
    partialOrSkippedPlannedCount: partialOrSkipped,
    abandon: session.status === 'ABANDONED',
  });

  let updated = session;
  await db.withTransactionAsync(async () => {
    const fresh = await getWorkoutSession(db, sessionId);
    if (!fresh || !TERMINAL.has(fresh.status)) {
      throw new Error('Статус тренировки изменился.');
    }
    updated = await updateWorkoutSession(db, {
      ...fresh,
      status: nextStatus,
      updatedAt: now,
    });

    if (fresh.scheduledWorkoutId) {
      const scheduled = await getScheduledWorkout(db, fresh.scheduledWorkoutId);
      if (
        scheduled &&
        (scheduled.status === 'COMPLETED' ||
          scheduled.status === 'PARTIALLY_COMPLETED' ||
          scheduled.status === 'ABANDONED' ||
          scheduled.status === 'IN_PROGRESS')
      ) {
        const fromStatus = scheduled.status;
        if (fromStatus !== nextStatus) {
          await updateScheduledWorkout(db, {
            ...scheduled,
            status: nextStatus,
            updatedAt: now,
          });
          await appendScheduleEvent(db, {
            scheduledWorkoutId: scheduled.id,
            eventType: nextStatus,
            source: 'user',
            now,
            fromLocalDate: scheduled.localDate,
            toLocalDate: scheduled.localDate,
            fromStatus,
            toStatus: nextStatus,
          });
        }
      }
    }

    if (session.status !== nextStatus) {
      await appendHistoryEditEvent(db, {
        sessionId,
        entityId: sessionId,
        entityKind: 'workout_session',
        changedFields: ['status'],
        previousValues: { status: session.status },
        nextValues: { status: nextStatus },
        now,
      });
    }
  });

  return updated;
}

export async function editHistoricalStrengthSet(
  db: SQLiteDatabase,
  input: {
    setId: string;
    weightKg: number | null;
    reps: number;
    setType?: StrengthSetType;
    rirSelection?: RirSelection;
    subjectiveEffort?: SubjectiveEffort | null;
    comment?: string | null;
    reason?: string | null;
    now?: string;
  },
): Promise<StrengthSet> {
  const now = input.now ?? nowIsoUtc();
  const current = await getStrengthSet(db, input.setId);
  if (!current) {
    throw new Error('Подход не найден.');
  }
  const item = await getWorkoutItem(db, current.workoutItemId);
  if (!item) {
    throw new Error('Упражнение не найдено.');
  }
  await assertHistoricalEditAllowed(db, item.workoutSessionId);
  if (input.reps < 1) {
    throw new Error('Укажите положительное число повторений.');
  }

  const previousValues = {
    actualWeightKg: current.actualWeightKg,
    actualReps: current.actualReps,
    setType: current.setType,
    rir: current.rir,
    rirIsFourPlus: current.rirIsFourPlus,
    subjectiveEffort: current.subjectiveEffort,
    comment: current.comment,
  };

  const rir =
    input.rirSelection !== undefined ? encodeRir(input.rirSelection) : null;

  const next: StrengthSet = {
    ...current,
    actualWeightKg: input.weightKg,
    actualReps: input.reps,
    setType: input.setType ?? current.setType,
    rir: rir ? rir.rir : current.rir,
    rirIsFourPlus: rir ? rir.rirIsFourPlus : current.rirIsFourPlus,
    subjectiveEffort:
      input.subjectiveEffort !== undefined
        ? input.subjectiveEffort
        : current.subjectiveEffort,
    comment: input.comment !== undefined ? input.comment : current.comment,
    status: 'CONFIRMED',
    weightOrigin: 'USER_EDIT',
    repsOrigin: 'USER_EDIT',
    performedAt: current.performedAt ?? now,
    updatedAt: now,
  };

  await db.withTransactionAsync(async () => {
    await updateStrengthSet(db, next);
    await appendHistoryEditEvent(db, {
      sessionId: item.workoutSessionId,
      entityId: current.id,
      entityKind: 'strength_set',
      changedFields: Object.keys(previousValues),
      previousValues,
      nextValues: {
        actualWeightKg: next.actualWeightKg,
        actualReps: next.actualReps,
        setType: next.setType,
        rir: next.rir,
        rirIsFourPlus: next.rirIsFourPlus,
        subjectiveEffort: next.subjectiveEffort,
        comment: next.comment,
      },
      reason: input.reason,
      now,
    });
  });

  await recalculateTerminalSessionAfterHistoricalEdit(db, item.workoutSessionId, now);
  return next;
}

export async function addHistoricalStrengthSet(
  db: SQLiteDatabase,
  input: {
    workoutItemId: string;
    setType?: StrengthSetType;
    weightKg: number | null;
    reps: number;
    reason?: string | null;
    now?: string;
  },
): Promise<StrengthSet> {
  const now = input.now ?? nowIsoUtc();
  const item = await getWorkoutItem(db, input.workoutItemId);
  if (!item) {
    throw new Error('Упражнение не найдено.');
  }
  await assertHistoricalEditAllowed(db, item.workoutSessionId);
  if (item.loadKind !== 'strength') {
    throw new Error('Подходы доступны только для силовых упражнений.');
  }
  if (input.reps < 1) {
    throw new Error('Укажите положительное число повторений.');
  }

  const sets = await listStrengthSetsByWorkoutItem(db, item.id);
  const setType = input.setType ?? 'WORKING';
  const created: StrengthSet = {
    id: createId(),
    workoutItemId: item.id,
    setIndex: allocateNextSetIndex(sets.map((set) => set.setIndex)),
    setType,
    status: 'CONFIRMED',
    planMinReps: null,
    planMaxReps: null,
    planWeightKg: null,
    actualReps: input.reps,
    actualWeightKg: input.weightKg,
    weightOrigin: input.weightKg == null ? 'ABSENT' : 'USER_EDIT',
    repsOrigin: 'USER_EDIT',
    weightAccountingMode: sets[0]?.weightAccountingMode ?? 'UNSUPPORTED',
    implementCount: sets[0]?.implementCount ?? null,
    side: sets[0]?.side ?? null,
    equipmentId: item.equipmentId,
    equipmentSnapshotJson: item.equipmentSnapshotJson,
    rir: null,
    rirIsFourPlus: false,
    subjectiveEffort: null,
    comment: null,
    performedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  await db.withTransactionAsync(async () => {
    await insertStrengthSet(db, created);
    if (item.status === 'NOT_STARTED' || item.status === 'SKIPPED') {
      await updateWorkoutItem(db, {
        ...item,
        status: 'PARTIAL',
        updatedAt: now,
      });
    }
    await appendHistoryEditEvent(db, {
      sessionId: item.workoutSessionId,
      entityId: created.id,
      entityKind: 'strength_set',
      changedFields: ['created'],
      previousValues: {},
      nextValues: {
        actualWeightKg: created.actualWeightKg,
        actualReps: created.actualReps,
        setType: created.setType,
      },
      reason: input.reason,
      now,
    });
  });

  await recalculateTerminalSessionAfterHistoricalEdit(db, item.workoutSessionId, now);
  return created;
}

export async function removeHistoricalStrengthSet(
  db: SQLiteDatabase,
  setId: string,
  input?: { reason?: string | null; now?: string },
): Promise<void> {
  const now = input?.now ?? nowIsoUtc();
  const current = await getStrengthSet(db, setId);
  if (!current) {
    throw new Error('Подход не найден.');
  }
  const item = await getWorkoutItem(db, current.workoutItemId);
  if (!item) {
    throw new Error('Упражнение не найдено.');
  }
  await assertHistoricalEditAllowed(db, item.workoutSessionId);

  await db.withTransactionAsync(async () => {
    await deleteStrengthSet(db, setId);
    await shiftStrengthSetIndexesAfterDelete(db, {
      workoutItemId: item.id,
      deletedIndex: current.setIndex,
      nowIso: now,
    });
    await appendHistoryEditEvent(db, {
      sessionId: item.workoutSessionId,
      entityId: setId,
      entityKind: 'strength_set',
      changedFields: ['deleted'],
      previousValues: {
        actualWeightKg: current.actualWeightKg,
        actualReps: current.actualReps,
        setType: current.setType,
      },
      nextValues: {},
      reason: input?.reason,
      now,
    });
  });

  await recalculateTerminalSessionAfterHistoricalEdit(db, item.workoutSessionId, now);
}

/** Проверка: floating уже продвинут — для тестов идемпотентности. */
export async function wasFloatingAdvancedForSession(
  db: SQLiteDatabase,
  session: WorkoutSession,
): Promise<boolean> {
  if (session.sequenceAdvanced) {
    return true;
  }
  if (!session.scheduledWorkoutId) {
    return false;
  }
  const events = await listScheduleEvents(db, session.scheduledWorkoutId);
  return events.some((event) => event.eventType === 'SEQUENCE_ADVANCED');
}
