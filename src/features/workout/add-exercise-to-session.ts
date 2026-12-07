import type { SQLiteDatabase } from 'expo-sqlite';

import { getEquipment } from '@/database/repositories/equipment-repository';
import { getExercise } from '@/database/repositories/exercises-repository';
import {
  insertStrengthSet,
  listStrengthSetsByWorkoutItem,
} from '@/database/repositories/strength-sets-repository';
import {
  getWorkoutItem,
  insertWorkoutItem,
  listWorkoutItemsBySession,
} from '@/database/repositories/workout-items-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import type { StrengthSet, WorkoutItem } from '@/domain/workout/schemas';
import { setActiveWorkoutItemPreference } from '@/features/workout/active-item-preference';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

function mapDumbbellMode(
  mode: 'per_dumbbell' | 'pair_total' | null,
): 'PER_DUMBBELL' | 'PAIR_TOTAL' | 'UNSUPPORTED' {
  if (mode === 'per_dumbbell') {
    return 'PER_DUMBBELL';
  }
  if (mode === 'pair_total') {
    return 'PAIR_TOTAL';
  }
  return 'UNSUPPORTED';
}

/**
 * Добавляет упражнение в активную (в т.ч. свободную) сессию.
 * Не создаёт программу/шаблон/календарь. Для силы сразу готовит один пустой подход.
 */
export async function addExerciseToSession(
  db: SQLiteDatabase,
  input: {
    sessionId: string;
    exerciseId: string;
    equipmentId?: string | null;
    now?: string;
  },
): Promise<WorkoutItem> {
  const now = input.now ?? nowIsoUtc();
  const session = await getWorkoutSession(db, input.sessionId);
  if (!session || (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED')) {
    throw new Error('Добавлять упражнения можно только в незавершённой тренировке.');
  }

  const exercise = await getExercise(db, input.exerciseId);
  if (!exercise || exercise.isArchived) {
    throw new Error('Упражнение не найдено или в архиве.');
  }
  if (exercise.loadKind !== 'strength') {
    throw new Error(
      'В этой итерации в свободную тренировку можно добавить только силовое упражнение. Кардио — в 4.3.',
    );
  }

  const equipmentId = input.equipmentId ?? null;
  const equipment = equipmentId ? await getEquipment(db, equipmentId) : null;
  if (equipmentId && !equipment) {
    throw new Error('Выбранное оборудование не найдено.');
  }

  const existing = await listWorkoutItemsBySession(db, session.id);
  const nextOrder =
    existing.reduce((max, item) => Math.max(max, item.actualSortOrder, item.planSortOrder), -1) + 1;

  const planParamsJson = JSON.stringify({
    kind: 'strength',
    sets: 0,
    minReps: 1,
    maxReps: 1,
    weightKg: null,
    restSeconds: exercise.recommendedRestSeconds,
    targetRir: null,
    dumbbellWeightMode: exercise.dumbbellWeightMode,
    notes: null,
    freeForm: true,
  });

  const item: WorkoutItem = {
    id: createId(),
    workoutSessionId: session.id,
    exerciseId: exercise.id,
    equipmentId,
    sourceTemplateItemId: null,
    logicalItemId: createId(),
    exerciseNameSnapshot: exercise.name,
    loadKind: 'strength',
    muscleGroupsJson: JSON.stringify(exercise.muscles),
    equipmentSnapshotJson: equipment
      ? JSON.stringify({
          id: equipment.id,
          name: equipment.name,
          weightMinKg: equipment.weightMinKg,
          weightMaxKg: equipment.weightMaxKg,
          weightStepKg: equipment.weightStepKg,
          availableWeightsKg: equipment.availableWeightsKg,
        })
      : null,
    planParamsJson,
    actualParamsJson: null,
    planSortOrder: nextOrder,
    actualSortOrder: nextOrder,
    status: 'NOT_STARTED',
    addSource: 'ADDED',
    skipOrReplaceReason: null,
    comment: null,
    replacesItemId: null,
    createdAt: now,
    updatedAt: now,
  };

  await db.withTransactionAsync(async () => {
    await insertWorkoutItem(db, item);
    await insertStrengthSet(db, {
      id: createId(),
      workoutItemId: item.id,
      setIndex: 1,
      setType: 'WORKING',
      planWeightKg: null,
      planMinReps: null,
      planMaxReps: null,
      actualWeightKg: null,
      actualReps: null,
      weightOrigin: 'ABSENT',
      repsOrigin: 'ABSENT',
      weightAccountingMode: mapDumbbellMode(exercise.dumbbellWeightMode),
      implementCount: exercise.dumbbellWeightMode ? 2 : null,
      side: null,
      rir: null,
      rirIsFourPlus: false,
      subjectiveEffort: null,
      status: 'PLANNED',
      equipmentId,
      equipmentSnapshotJson: item.equipmentSnapshotJson,
      performedAt: null,
      comment: null,
      createdAt: now,
      updatedAt: now,
    });
    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: session.id,
      eventType: 'ITEM_ADDED',
      occurredAt: now,
      payloadJson: JSON.stringify({
        workoutItemId: item.id,
        exerciseId: exercise.id,
        equipmentId,
        source: 'ADDED',
      }),
      comment: null,
      createdAt: now,
    });
    await setActiveWorkoutItemPreference(db, session.id, item.id, now);
  });

  return item;
}

/** Добавляет следующий пустой рабочий подход к упражнению без фиктивного плана. */
export async function addWorkingSetToItem(
  db: SQLiteDatabase,
  workoutItemId: string,
  now = nowIsoUtc(),
): Promise<StrengthSet> {
  const item = await getWorkoutItem(db, workoutItemId);
  if (!item) {
    throw new Error('Упражнение сессии не найдено.');
  }
  const session = await getWorkoutSession(db, item.workoutSessionId);
  if (!session || (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED')) {
    throw new Error('Добавлять подходы можно только в незавершённой тренировке.');
  }
  if (item.loadKind !== 'strength') {
    throw new Error('Подходы доступны только для силовых упражнений.');
  }

  const sets = await listStrengthSetsByWorkoutItem(db, item.id);
  const nextIndex = sets.reduce((max, set) => Math.max(max, set.setIndex), 0) + 1;
  const template = sets[sets.length - 1] ?? null;

  return insertStrengthSet(db, {
    id: createId(),
    workoutItemId: item.id,
    setIndex: nextIndex,
    setType: 'WORKING',
    planWeightKg: null,
    planMinReps: null,
    planMaxReps: null,
    actualWeightKg: null,
    actualReps: null,
    weightOrigin: 'ABSENT',
    repsOrigin: 'ABSENT',
    weightAccountingMode: template?.weightAccountingMode ?? 'UNSUPPORTED',
    implementCount: template?.implementCount ?? null,
    side: null,
    rir: null,
    rirIsFourPlus: false,
    subjectiveEffort: null,
    status: 'PLANNED',
    equipmentId: item.equipmentId,
    equipmentSnapshotJson: item.equipmentSnapshotJson,
    performedAt: null,
    comment: null,
    createdAt: now,
    updatedAt: now,
  });
}
