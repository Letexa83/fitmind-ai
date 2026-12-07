import type { SQLiteDatabase } from 'expo-sqlite';

import { getCardioSessionByWorkoutItem } from '@/database/repositories/cardio-sessions-repository';
import { getEquipment } from '@/database/repositories/equipment-repository';
import { getExercise } from '@/database/repositories/exercises-repository';
import {
  insertStrengthSet,
  listStrengthSetsByWorkoutItem,
  updateStrengthSet,
} from '@/database/repositories/strength-sets-repository';
import {
  getWorkoutItem,
  insertWorkoutItem,
  listWorkoutItemsBySession,
  updateWorkoutItem,
} from '@/database/repositories/workout-items-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import { getAppSettings } from '@/database/repositories/settings-repository';
import type { WorkoutItem } from '@/domain/workout/schemas';
import { setActiveWorkoutItemPreference } from '@/features/workout/active-item-preference';
import { createPlannedCardioSessionForItem } from '@/features/workout/create-cardio-session';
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

async function requireOpenSessionItem(db: SQLiteDatabase, workoutItemId: string) {
  const item = await getWorkoutItem(db, workoutItemId);
  if (!item) {
    throw new Error('Упражнение сессии не найдено.');
  }
  const session = await getWorkoutSession(db, item.workoutSessionId);
  if (!session || (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED')) {
    throw new Error('Действие доступно только в незавершённой тренировке.');
  }
  return { item, session };
}

/**
 * Замена упражнения.
 * С подтверждёнными подходами — сохраняем исходный item и создаём REPLACEMENT.
 */
export async function replaceWorkoutExercise(
  db: SQLiteDatabase,
  input: {
    workoutItemId: string;
    newExerciseId: string;
    equipmentId?: string | null;
    reason?: string | null;
    now?: string;
  },
): Promise<WorkoutItem> {
  const now = input.now ?? nowIsoUtc();
  const { item, session } = await requireOpenSessionItem(db, input.workoutItemId);
  if (item.status === 'REPLACED') {
    throw new Error('Упражнение уже заменено.');
  }

  const exercise = await getExercise(db, input.newExerciseId);
  if (!exercise || exercise.isArchived) {
    throw new Error('Новое упражнение не найдено или в архиве.');
  }
  if (
    exercise.loadKind !== 'strength' &&
    exercise.loadKind !== 'swimming' &&
    exercise.loadKind !== 'bike' &&
    exercise.loadKind !== 'treadmill'
  ) {
    throw new Error('Этот тип упражнения нельзя использовать для замены.');
  }

  const equipmentId = input.equipmentId ?? null;
  const equipment = equipmentId ? await getEquipment(db, equipmentId) : null;
  if (equipmentId && !equipment) {
    throw new Error('Оборудование не найдено.');
  }

  const sets = await listStrengthSetsByWorkoutItem(db, item.id);
  const cardio = await getCardioSessionByWorkoutItem(db, item.id);
  const hasConfirmed =
    sets.some((set) => set.status === 'CONFIRMED') || cardio?.status === 'CONFIRMED';
  const existing = await listWorkoutItemsBySession(db, session.id);
  const nextOrder =
    existing.reduce((max, row) => Math.max(max, row.actualSortOrder, row.planSortOrder), -1) + 1;
  const settings = await getAppSettings(db);

  const equipmentSnapshotJson = equipment
    ? JSON.stringify({
        id: equipment.id,
        name: equipment.name,
        weightMinKg: equipment.weightMinKg,
        weightMaxKg: equipment.weightMaxKg,
        weightStepKg: equipment.weightStepKg,
        availableWeightsKg: equipment.availableWeightsKg,
      })
    : null;

  const planParamsJson =
    exercise.loadKind === 'strength'
      ? JSON.stringify({
          kind: 'strength',
          sets: 0,
          minReps: 1,
          maxReps: 1,
          weightKg: null,
          restSeconds: null,
          warmupRestSeconds: null,
          autoStartRestTimer: null,
          targetRir: null,
          dumbbellWeightMode: exercise.dumbbellWeightMode,
          notes: null,
          freeForm: true,
        })
      : exercise.loadKind === 'swimming'
        ? JSON.stringify({
            kind: 'swimming',
            distanceMeters: 500,
            durationSeconds: null,
            poolLengthMeters: settings.preferredPoolLengthMeters ?? 25,
            stroke: settings.preferredSwimStroke ?? 'breaststroke',
            targetIntensity: null,
            notes: null,
            freeForm: true,
          })
        : exercise.loadKind === 'treadmill'
          ? JSON.stringify({
              kind: 'treadmill',
              distanceMeters: 2500,
              durationSeconds: 1800,
              mode: 'walking',
              targetSpeedKmh: null,
              inclinePercent: null,
              targetIntensity: null,
              notes: null,
              freeForm: true,
            })
          : JSON.stringify({
              kind: 'bike',
              distanceMeters: 10000,
              durationSeconds: 1800,
              resistanceLevel: 5,
              targetIntensity: null,
              notes: null,
              freeForm: true,
            });

  let resultItem: WorkoutItem = item;

  await db.withTransactionAsync(async () => {
    if (!hasConfirmed && item.addSource === 'ADDED' && item.loadKind === exercise.loadKind) {
      resultItem = await updateWorkoutItem(db, {
        ...item,
        exerciseId: exercise.id,
        exerciseNameSnapshot: exercise.name,
        loadKind: exercise.loadKind,
        equipmentId,
        equipmentSnapshotJson,
        muscleGroupsJson: JSON.stringify(exercise.muscles),
        planParamsJson,
        skipOrReplaceReason: input.reason ?? null,
        updatedAt: now,
      });
    } else {
      await updateWorkoutItem(db, {
        ...item,
        status: hasConfirmed ? 'PARTIAL' : 'REPLACED',
        skipOrReplaceReason: input.reason ?? item.skipOrReplaceReason,
        updatedAt: now,
      });

      const replacement: WorkoutItem = {
        id: createId(),
        workoutSessionId: session.id,
        exerciseId: exercise.id,
        equipmentId,
        sourceTemplateItemId: item.sourceTemplateItemId,
        logicalItemId: item.logicalItemId,
        exerciseNameSnapshot: exercise.name,
        loadKind: exercise.loadKind,
        muscleGroupsJson: JSON.stringify(exercise.muscles),
        equipmentSnapshotJson,
        planParamsJson: hasConfirmed ? planParamsJson : item.planParamsJson,
        actualParamsJson: null,
        planSortOrder: item.planSortOrder,
        actualSortOrder: nextOrder,
        status: 'NOT_STARTED',
        addSource: 'REPLACEMENT',
        skipOrReplaceReason: input.reason ?? null,
        comment: null,
        replacesItemId: item.id,
        createdAt: now,
        updatedAt: now,
      };
      await insertWorkoutItem(db, replacement);
      if (exercise.loadKind === 'strength') {
        await insertStrengthSet(db, {
          id: createId(),
          workoutItemId: replacement.id,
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
          equipmentSnapshotJson,
          performedAt: null,
          comment: null,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        await createPlannedCardioSessionForItem(db, { item: replacement, now });
      }
      resultItem = replacement;
      await setActiveWorkoutItemPreference(db, session.id, replacement.id, now);
    }

    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: session.id,
      eventType: 'ITEM_REPLACED',
      occurredAt: now,
      payloadJson: JSON.stringify({
        fromItemId: item.id,
        toItemId: resultItem.id,
        newExerciseId: exercise.id,
        reason: input.reason ?? null,
        preservedConfirmedResults: hasConfirmed,
      }),
      comment: null,
      createdAt: now,
    });
  });

  return resultItem;
}

/**
 * Смена оборудования после части подходов → новый workout_item с тем же logicalItemId.
 */
export async function changeWorkoutItemEquipment(
  db: SQLiteDatabase,
  input: {
    workoutItemId: string;
    newEquipmentId: string;
    reason?: string | null;
    now?: string;
  },
): Promise<WorkoutItem> {
  const now = input.now ?? nowIsoUtc();
  const { item, session } = await requireOpenSessionItem(db, input.workoutItemId);
  if (item.loadKind !== 'strength') {
    throw new Error('Смена оборудования поддерживается для силовых упражнений.');
  }

  const equipment = await getEquipment(db, input.newEquipmentId);
  if (!equipment) {
    throw new Error('Оборудование не найдено.');
  }

  const sets = await listStrengthSetsByWorkoutItem(db, item.id);
  const confirmed = sets.filter((set) => set.status === 'CONFIRMED');
  const equipmentSnapshotJson = JSON.stringify({
    id: equipment.id,
    name: equipment.name,
    weightMinKg: equipment.weightMinKg,
    weightMaxKg: equipment.weightMaxKg,
    weightStepKg: equipment.weightStepKg,
    availableWeightsKg: equipment.availableWeightsKg,
  });

  if (confirmed.length === 0) {
    const updated = await updateWorkoutItem(db, {
      ...item,
      equipmentId: equipment.id,
      equipmentSnapshotJson,
      skipOrReplaceReason: input.reason ?? item.skipOrReplaceReason,
      updatedAt: now,
    });
    for (const set of sets) {
      await updateStrengthSet(db, {
        ...set,
        equipmentId: equipment.id,
        equipmentSnapshotJson,
        updatedAt: now,
      });
    }
    return updated;
  }

  const existing = await listWorkoutItemsBySession(db, session.id);
  const nextOrder =
    existing.reduce((max, row) => Math.max(max, row.actualSortOrder, row.planSortOrder), -1) + 1;

  const remainingWorkingPlan = (() => {
    try {
      const plan = JSON.parse(item.planParamsJson) as { sets?: number };
      const planned = typeof plan.sets === 'number' ? plan.sets : 0;
      const doneWorking = confirmed.filter((set) => set.setType === 'WORKING').length;
      return Math.max(0, planned - doneWorking);
    } catch {
      return 0;
    }
  })();

  let replacement!: WorkoutItem;
  await db.withTransactionAsync(async () => {
    await updateWorkoutItem(db, {
      ...item,
      status: 'PARTIAL',
      updatedAt: now,
    });

    replacement = {
      id: createId(),
      workoutSessionId: session.id,
      exerciseId: item.exerciseId,
      equipmentId: equipment.id,
      sourceTemplateItemId: item.sourceTemplateItemId,
      logicalItemId: item.logicalItemId,
      exerciseNameSnapshot: item.exerciseNameSnapshot,
      loadKind: item.loadKind,
      muscleGroupsJson: item.muscleGroupsJson,
      equipmentSnapshotJson,
      planParamsJson: item.planParamsJson,
      actualParamsJson: null,
      planSortOrder: item.planSortOrder,
      actualSortOrder: nextOrder,
      status: 'NOT_STARTED',
      addSource: 'REPLACEMENT',
      skipOrReplaceReason: input.reason ?? 'Смена оборудования',
      comment: null,
      replacesItemId: item.id,
      createdAt: now,
      updatedAt: now,
    };
    await insertWorkoutItem(db, replacement);

    const draftCount = Math.max(1, remainingWorkingPlan);
    const template = confirmed[confirmed.length - 1]!;
    for (let index = 1; index <= draftCount; index += 1) {
      await insertStrengthSet(db, {
        id: createId(),
        workoutItemId: replacement.id,
        setIndex: index,
        setType: 'WORKING',
        planWeightKg: template.planWeightKg,
        planMinReps: template.planMinReps,
        planMaxReps: template.planMaxReps,
        actualWeightKg: null,
        actualReps: null,
        weightOrigin: 'ABSENT',
        repsOrigin: 'ABSENT',
        weightAccountingMode: template.weightAccountingMode,
        implementCount: template.implementCount,
        side: template.side,
        rir: null,
        rirIsFourPlus: false,
        subjectiveEffort: null,
        status: 'PLANNED',
        equipmentId: equipment.id,
        equipmentSnapshotJson,
        performedAt: null,
        comment: null,
        createdAt: now,
        updatedAt: now,
      });
    }

    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: session.id,
      eventType: 'EQUIPMENT_CHANGED',
      occurredAt: now,
      payloadJson: JSON.stringify({
        fromItemId: item.id,
        toItemId: replacement.id,
        equipmentId: equipment.id,
        confirmedSetsKeptOnSource: confirmed.length,
      }),
      comment: null,
      createdAt: now,
    });
    await setActiveWorkoutItemPreference(db, session.id, replacement.id, now);
  });

  return replacement;
}

export async function skipWorkoutItem(
  db: SQLiteDatabase,
  input: { workoutItemId: string; reason?: string | null; now?: string },
): Promise<WorkoutItem> {
  const now = input.now ?? nowIsoUtc();
  const { item, session } = await requireOpenSessionItem(db, input.workoutItemId);
  const sets = await listStrengthSetsByWorkoutItem(db, item.id);
  const cardio = await getCardioSessionByWorkoutItem(db, item.id);
  const hasConfirmed =
    sets.some((set) => set.status === 'CONFIRMED') || cardio?.status === 'CONFIRMED';

  const updated = await updateWorkoutItem(db, {
    ...item,
    status: hasConfirmed ? 'PARTIAL' : 'SKIPPED',
    skipOrReplaceReason: input.reason ?? item.skipOrReplaceReason,
    updatedAt: now,
  });

  await appendWorkoutSessionEvent(db, {
    id: createId(),
    workoutSessionId: session.id,
    eventType: 'ITEM_SKIPPED',
    occurredAt: now,
    payloadJson: JSON.stringify({
      workoutItemId: item.id,
      partial: hasConfirmed,
      reason: input.reason ?? null,
    }),
    comment: null,
    createdAt: now,
  });

  return updated;
}

export async function reopenSkippedWorkoutItem(
  db: SQLiteDatabase,
  workoutItemId: string,
  now = nowIsoUtc(),
): Promise<WorkoutItem> {
  const { item, session } = await requireOpenSessionItem(db, workoutItemId);
  if (item.status !== 'SKIPPED') {
    throw new Error('Вернуть можно только пропущенное упражнение.');
  }
  const updated = await updateWorkoutItem(db, {
    ...item,
    status: 'NOT_STARTED',
    updatedAt: now,
  });
  await setActiveWorkoutItemPreference(db, session.id, item.id, now);
  return updated;
}
