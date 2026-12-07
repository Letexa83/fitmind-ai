import type { SQLiteDatabase } from 'expo-sqlite';

import { getEquipment } from '@/database/repositories/equipment-repository';
import { getExercise } from '@/database/repositories/exercises-repository';
import { insertStrengthSet } from '@/database/repositories/strength-sets-repository';
import {
  getWorkoutItem,
  insertWorkoutItem,
  listWorkoutItemsBySession,
} from '@/database/repositories/workout-items-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import { getAppSettings } from '@/database/repositories/settings-repository';
import { isCardioLoadKind, type LoadKind } from '@/domain/exercises/constants';
import type { StrengthSet, WorkoutItem } from '@/domain/workout/schemas';
import { setActiveWorkoutItemPreference } from '@/features/workout/active-item-preference';
import { createPlannedCardioSessionForItem } from '@/features/workout/create-cardio-session';
import { addStrengthSetToItem } from '@/features/workout/manage-strength-sets';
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

function freePlanParamsJson(
  loadKind: LoadKind,
  input: {
    dumbbellWeightMode: 'per_dumbbell' | 'pair_total' | null;
    preferredPoolLengthMeters: number | null;
    preferredSwimStroke: string | null;
  },
): string {
  if (loadKind === 'strength') {
    return JSON.stringify({
      kind: 'strength',
      sets: 0,
      minReps: 1,
      maxReps: 1,
      weightKg: null,
      restSeconds: null,
      warmupRestSeconds: null,
      autoStartRestTimer: null,
      targetRir: null,
      dumbbellWeightMode: input.dumbbellWeightMode,
      notes: null,
      freeForm: true,
    });
  }
  if (loadKind === 'swimming') {
    return JSON.stringify({
      kind: 'swimming',
      distanceMeters: 500,
      durationSeconds: null,
      poolLengthMeters: input.preferredPoolLengthMeters ?? 25,
      stroke: input.preferredSwimStroke ?? 'breaststroke',
      targetIntensity: null,
      notes: null,
      freeForm: true,
    });
  }
  if (loadKind === 'treadmill') {
    return JSON.stringify({
      kind: 'treadmill',
      distanceMeters: 2500,
      durationSeconds: 1800,
      mode: 'walking',
      targetSpeedKmh: null,
      inclinePercent: null,
      targetIntensity: null,
      notes: null,
      freeForm: true,
    });
  }
  return JSON.stringify({
    kind: 'bike',
    distanceMeters: 10000,
    durationSeconds: 1800,
    resistanceLevel: 5,
    targetIntensity: null,
    notes: null,
    freeForm: true,
  });
}

/**
 * Добавляет упражнение в активную (в т.ч. свободную) сессию.
 * Не создаёт программу/шаблон/календарь.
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
  if (exercise.loadKind !== 'strength' && !isCardioLoadKind(exercise.loadKind)) {
    throw new Error('Этот тип упражнения пока нельзя добавить в тренировку.');
  }

  const equipmentId = input.equipmentId ?? null;
  const equipment = equipmentId ? await getEquipment(db, equipmentId) : null;
  if (equipmentId && !equipment) {
    throw new Error('Выбранное оборудование не найдено.');
  }

  const settings = await getAppSettings(db);
  const existing = await listWorkoutItemsBySession(db, session.id);
  const nextOrder =
    existing.reduce((max, item) => Math.max(max, item.actualSortOrder, item.planSortOrder), -1) + 1;

  const planParamsJson = freePlanParamsJson(exercise.loadKind, {
    dumbbellWeightMode: exercise.dumbbellWeightMode,
    preferredPoolLengthMeters: settings.preferredPoolLengthMeters,
    preferredSwimStroke: settings.preferredSwimStroke,
  });

  const item: WorkoutItem = {
    id: createId(),
    workoutSessionId: session.id,
    exerciseId: exercise.id,
    equipmentId,
    sourceTemplateItemId: null,
    logicalItemId: createId(),
    exerciseNameSnapshot: exercise.name,
    loadKind: exercise.loadKind,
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
    if (exercise.loadKind === 'strength') {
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
    } else {
      await createPlannedCardioSessionForItem(db, { item, now });
    }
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
        loadKind: exercise.loadKind,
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

  return addStrengthSetToItem(db, {
    workoutItemId,
    setType: 'WORKING',
    now,
  });
}
