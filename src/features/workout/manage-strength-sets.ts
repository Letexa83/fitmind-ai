import type { SQLiteDatabase } from 'expo-sqlite';

import { detachRestTimersFromStrengthSet } from '@/database/repositories/rest-timers-repository';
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
  updateWorkoutItem,
} from '@/database/repositories/workout-items-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import type { StrengthSetType } from '@/domain/workout/constants';
import { allocateNextSetIndex } from '@/domain/workout/set-index';
import type { StrengthSet } from '@/domain/workout/schemas';
import { encodeRir, type RirSelection } from '@/domain/workout/rir';
import type { SubjectiveEffort } from '@/domain/workout/subjective-effort';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

async function requireOpenItem(db: SQLiteDatabase, workoutItemId: string) {
  const item = await getWorkoutItem(db, workoutItemId);
  if (!item) {
    throw new Error('Упражнение сессии не найдено.');
  }
  const session = await getWorkoutSession(db, item.workoutSessionId);
  if (!session || (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED')) {
    throw new Error('Изменять подходы можно только в незавершённой тренировке.');
  }
  if (item.loadKind !== 'strength') {
    throw new Error('Подходы доступны только для силовых упражнений.');
  }
  if (item.status === 'SKIPPED' || item.status === 'REPLACED') {
    throw new Error('Это упражнение пропущено или заменено.');
  }
  return { item, session };
}

function suggestFromLast(
  sets: readonly StrengthSet[],
  setType: StrengthSetType,
): Pick<
  StrengthSet,
  | 'actualWeightKg'
  | 'actualReps'
  | 'weightOrigin'
  | 'repsOrigin'
  | 'weightAccountingMode'
  | 'implementCount'
  | 'side'
  | 'equipmentId'
  | 'equipmentSnapshotJson'
> {
  const sameType = [...sets].reverse().find((set) => set.setType === setType) ?? null;
  const any = [...sets].reverse()[0] ?? null;
  const template = sameType ?? any;
  if (!template) {
    return {
      actualWeightKg: null,
      actualReps: null,
      weightOrigin: 'ABSENT',
      repsOrigin: 'ABSENT',
      weightAccountingMode: 'UNSUPPORTED',
      implementCount: null,
      side: null,
      equipmentId: null,
      equipmentSnapshotJson: null,
    };
  }
  const confirmed = template.status === 'CONFIRMED';
  return {
    actualWeightKg: template.actualWeightKg,
    actualReps: template.actualReps,
    weightOrigin: confirmed
      ? 'FROM_PREVIOUS'
      : template.weightOrigin === 'ABSENT'
        ? 'ABSENT'
        : 'FROM_PREVIOUS',
    repsOrigin: confirmed
      ? 'FROM_PREVIOUS'
      : template.repsOrigin === 'ABSENT'
        ? 'ABSENT'
        : 'FROM_PREVIOUS',
    weightAccountingMode: template.weightAccountingMode,
    implementCount: template.implementCount,
    side: template.side,
    equipmentId: template.equipmentId,
    equipmentSnapshotJson: template.equipmentSnapshotJson,
  };
}

export async function addStrengthSetToItem(
  db: SQLiteDatabase,
  input: {
    workoutItemId: string;
    setType: StrengthSetType;
    now?: string;
  },
): Promise<StrengthSet> {
  const now = input.now ?? nowIsoUtc();
  const { item } = await requireOpenItem(db, input.workoutItemId);
  const sets = await listStrengthSetsByWorkoutItem(db, item.id);
  const nextIndex = allocateNextSetIndex(sets.map((set) => set.setIndex));
  const suggestion = suggestFromLast(sets, input.setType);

  const created = await insertStrengthSet(db, {
    id: createId(),
    workoutItemId: item.id,
    setIndex: nextIndex,
    setType: input.setType,
    planWeightKg: null,
    planMinReps: null,
    planMaxReps: null,
    actualWeightKg: suggestion.actualWeightKg,
    actualReps: suggestion.actualReps,
    weightOrigin: suggestion.weightOrigin,
    repsOrigin: suggestion.repsOrigin,
    weightAccountingMode: suggestion.weightAccountingMode,
    implementCount: suggestion.implementCount,
    side: suggestion.side,
    rir: null,
    rirIsFourPlus: false,
    subjectiveEffort: null,
    status: 'PLANNED',
    equipmentId: suggestion.equipmentId ?? item.equipmentId,
    equipmentSnapshotJson: suggestion.equipmentSnapshotJson ?? item.equipmentSnapshotJson,
    performedAt: null,
    comment: null,
    createdAt: now,
    updatedAt: now,
  });

  if (item.status === 'COMPLETED' || item.status === 'PARTIAL') {
    await updateWorkoutItem(db, {
      ...item,
      status: 'IN_PROGRESS',
      updatedAt: now,
    });
  }

  return created;
}

/** Явно задаёт способ учёта веса для всех подходов упражнения (без смены факта). */
export async function setWeightAccountingModeForItem(
  db: SQLiteDatabase,
  input: {
    workoutItemId: string;
    weightAccountingMode: StrengthSet['weightAccountingMode'];
    now?: string;
  },
): Promise<void> {
  const now = input.now ?? nowIsoUtc();
  await requireOpenItem(db, input.workoutItemId);
  const sets = await listStrengthSetsByWorkoutItem(db, input.workoutItemId);
  for (const set of sets) {
    if (set.weightAccountingMode === input.weightAccountingMode) {
      continue;
    }
    await updateStrengthSet(db, {
      ...set,
      weightAccountingMode: input.weightAccountingMode,
      updatedAt: now,
    });
  }
}

export async function updateStrengthSetDraft(
  db: SQLiteDatabase,
  input: {
    strengthSetId: string;
    actualWeightKg?: number | null;
    actualReps?: number | null;
    setType?: StrengthSetType;
    side?: StrengthSet['side'];
    comment?: string | null;
    rirSelection?: RirSelection;
    subjectiveEffort?: SubjectiveEffort | null;
    weightAccountingMode?: StrengthSet['weightAccountingMode'];
    implementCount?: number | null;
    now?: string;
  },
): Promise<StrengthSet> {
  const now = input.now ?? nowIsoUtc();
  const set = await getStrengthSet(db, input.strengthSetId);
  if (!set) {
    throw new Error('Подход не найден.');
  }
  await requireOpenItem(db, set.workoutItemId);

  if (set.status === 'CONFIRMED') {
    throw new Error('Для изменения подтверждённого подхода используйте явное редактирование факта.');
  }

  const rir =
    input.rirSelection !== undefined ? encodeRir(input.rirSelection) : null;

  return updateStrengthSet(db, {
    ...set,
    actualWeightKg:
      input.actualWeightKg !== undefined ? input.actualWeightKg : set.actualWeightKg,
    actualReps: input.actualReps !== undefined ? input.actualReps : set.actualReps,
    setType: input.setType ?? set.setType,
    side: input.side !== undefined ? input.side : set.side,
    comment: input.comment !== undefined ? input.comment : set.comment,
    rir: rir ? rir.rir : set.rir,
    rirIsFourPlus: rir ? rir.rirIsFourPlus : set.rirIsFourPlus,
    subjectiveEffort:
      input.subjectiveEffort !== undefined ? input.subjectiveEffort : set.subjectiveEffort,
    weightAccountingMode: input.weightAccountingMode ?? set.weightAccountingMode,
    implementCount:
      input.implementCount !== undefined ? input.implementCount : set.implementCount,
    weightOrigin:
      input.actualWeightKg !== undefined && input.actualWeightKg !== set.actualWeightKg
        ? 'USER_EDIT'
        : set.weightOrigin,
    repsOrigin:
      input.actualReps !== undefined && input.actualReps !== set.actualReps
        ? 'USER_EDIT'
        : set.repsOrigin,
    updatedAt: now,
  });
}

/** Явная правка уже подтверждённого подхода (без автозапуска таймера). */
export async function editConfirmedStrengthSet(
  db: SQLiteDatabase,
  input: {
    strengthSetId: string;
    actualWeightKg: number | null;
    actualReps: number;
    setType?: StrengthSetType;
    side?: StrengthSet['side'];
    comment?: string | null;
    rirSelection?: RirSelection;
    subjectiveEffort?: SubjectiveEffort | null;
    now?: string;
  },
): Promise<StrengthSet> {
  const now = input.now ?? nowIsoUtc();
  const set = await getStrengthSet(db, input.strengthSetId);
  if (!set) {
    throw new Error('Подход не найден.');
  }
  const { session } = await requireOpenItem(db, set.workoutItemId);
  if (set.status !== 'CONFIRMED') {
    throw new Error('Редактирование факта доступно только для подтверждённого подхода.');
  }
  if (input.actualReps < 1) {
    throw new Error('Укажите положительное число повторений.');
  }

  const rir =
    input.rirSelection !== undefined ? encodeRir(input.rirSelection) : null;

  let updated = set;
  await db.withTransactionAsync(async () => {
    updated = await updateStrengthSet(db, {
      ...set,
      actualWeightKg: input.actualWeightKg,
      actualReps: input.actualReps,
      setType: input.setType ?? set.setType,
      side: input.side !== undefined ? input.side : set.side,
      comment: input.comment !== undefined ? input.comment : set.comment,
      rir: rir ? rir.rir : set.rir,
      rirIsFourPlus: rir ? rir.rirIsFourPlus : set.rirIsFourPlus,
      subjectiveEffort:
        input.subjectiveEffort !== undefined ? input.subjectiveEffort : set.subjectiveEffort,
      weightOrigin: 'CONFIRMED',
      repsOrigin: 'CONFIRMED',
      updatedAt: now,
    });
    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: session.id,
      eventType: 'SET_EDITED',
      occurredAt: now,
      payloadJson: JSON.stringify({
        strengthSetId: set.id,
        actualWeightKg: input.actualWeightKg,
        actualReps: input.actualReps,
      }),
      comment: null,
      createdAt: now,
    });
  });
  return updated;
}

export async function unconfirmStrengthSet(
  db: SQLiteDatabase,
  strengthSetId: string,
  now = nowIsoUtc(),
): Promise<StrengthSet> {
  const set = await getStrengthSet(db, strengthSetId);
  if (!set) {
    throw new Error('Подход не найден.');
  }
  const { session, item } = await requireOpenItem(db, set.workoutItemId);
  if (set.status !== 'CONFIRMED') {
    throw new Error('Подход ещё не подтверждён.');
  }

  let updated = set;
  await db.withTransactionAsync(async () => {
    updated = await updateStrengthSet(db, {
      ...set,
      status: 'PLANNED',
      performedAt: null,
      weightOrigin: set.actualWeightKg === null ? 'ABSENT' : 'USER_EDIT',
      repsOrigin: set.actualReps === null ? 'ABSENT' : 'USER_EDIT',
      updatedAt: now,
    });
    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: session.id,
      eventType: 'SET_EDITED',
      occurredAt: now,
      payloadJson: JSON.stringify({
        strengthSetId: set.id,
        action: 'UNCONFIRM',
      }),
      comment: null,
      createdAt: now,
    });
    if (item.status === 'COMPLETED' || item.status === 'PARTIAL') {
      await updateWorkoutItem(db, {
        ...item,
        status: 'IN_PROGRESS',
        updatedAt: now,
      });
    }
  });
  return updated;
}

export async function removeStrengthSet(
  db: SQLiteDatabase,
  strengthSetId: string,
  now = nowIsoUtc(),
): Promise<void> {
  const set = await getStrengthSet(db, strengthSetId);
  if (!set) {
    throw new Error('Подход не найден.');
  }
  const { session, item } = await requireOpenItem(db, set.workoutItemId);
  const sets = await listStrengthSetsByWorkoutItem(db, item.id);
  if (sets.length <= 1 && set.status !== 'CONFIRMED') {
    // Оставляем хотя бы один черновик для свободной/плановой карточки.
    throw new Error('Нельзя удалить единственный неподтверждённый подход. Очистите значения вручную.');
  }

  const deletedIndex = set.setIndex;
  await db.withTransactionAsync(async () => {
    // Любые rest_timers (в т.ч. COMPLETED) держат FK на подход — отвязать до DELETE.
    await detachRestTimersFromStrengthSet(db, set.id);
    await deleteStrengthSet(db, set.id);
    await shiftStrengthSetIndexesAfterDelete(db, {
      workoutItemId: item.id,
      deletedIndex,
      nowIso: now,
    });
    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: session.id,
      eventType: 'SET_EDITED',
      occurredAt: now,
      payloadJson: JSON.stringify({
        strengthSetId: set.id,
        action: 'DELETE',
        wasConfirmed: set.status === 'CONFIRMED',
        deletedIndex,
      }),
      comment: null,
      createdAt: now,
    });
  });
}

export async function copyStrengthSet(
  db: SQLiteDatabase,
  strengthSetId: string,
  now = nowIsoUtc(),
): Promise<StrengthSet> {
  const set = await getStrengthSet(db, strengthSetId);
  if (!set) {
    throw new Error('Подход не найден.');
  }
  await requireOpenItem(db, set.workoutItemId);
  const sets = await listStrengthSetsByWorkoutItem(db, set.workoutItemId);
  const nextIndex = allocateNextSetIndex(sets.map((row) => row.setIndex));

  return insertStrengthSet(db, {
    ...set,
    id: createId(),
    setIndex: nextIndex,
    status: 'PLANNED',
    performedAt: null,
    weightOrigin: set.status === 'CONFIRMED' ? 'FROM_PREVIOUS' : set.weightOrigin,
    repsOrigin: set.status === 'CONFIRMED' ? 'FROM_PREVIOUS' : set.repsOrigin,
    rir: null,
    rirIsFourPlus: false,
    subjectiveEffort: null,
    comment: null,
    createdAt: now,
    updatedAt: now,
  });
}
