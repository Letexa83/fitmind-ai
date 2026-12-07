import type { SQLiteDatabase } from 'expo-sqlite';

import { insertWorkoutItem } from '@/database/repositories/workout-items-repository';
import { insertStrengthSet } from '@/database/repositories/strength-sets-repository';
import { isCardioLoadKind } from '@/domain/exercises/constants';
import type { PlanSnapshot, WorkoutItem } from '@/domain/workout/schemas';
import { createPlannedCardioSessionForItem } from '@/features/workout/create-cardio-session';
import { createId } from '@/utils/id';

/**
 * Создаёт элементы сессии из снимка плана.
 * Для силовых — черновые PLANNED подходы (не CONFIRMED).
 * Для кардио — PLANNED cardio_session в той же транзакции вызывающей стороны.
 */
export async function createSessionItemsFromSnapshot(
  db: SQLiteDatabase,
  input: {
    sessionId: string;
    snapshot: PlanSnapshot;
    now: string;
  },
): Promise<WorkoutItem[]> {
  const created: WorkoutItem[] = [];

  for (const planItem of input.snapshot.items) {
    const item: WorkoutItem = {
      id: createId(),
      workoutSessionId: input.sessionId,
      exerciseId: planItem.exerciseId,
      equipmentId: planItem.equipmentId,
      sourceTemplateItemId: planItem.sourceTemplateItemId,
      logicalItemId: planItem.logicalItemId,
      exerciseNameSnapshot: planItem.exerciseName,
      loadKind: planItem.loadKind,
      muscleGroupsJson: planItem.muscleGroupsJson,
      equipmentSnapshotJson: planItem.equipmentSnapshotJson,
      planParamsJson: JSON.stringify(planItem.planParams),
      actualParamsJson: null,
      planSortOrder: planItem.sortOrder,
      actualSortOrder: planItem.sortOrder,
      status: 'NOT_STARTED',
      addSource: 'FROM_PLAN',
      skipOrReplaceReason: null,
      comment: null,
      replacesItemId: null,
      createdAt: input.now,
      updatedAt: input.now,
    };
    await insertWorkoutItem(db, item);
    created.push(item);

    if (isCardioLoadKind(planItem.loadKind)) {
      await createPlannedCardioSessionForItem(db, { item, now: input.now });
    }

    if (planItem.planParams.kind === 'strength') {
      const sets = planItem.planParams.sets;
      for (let index = 1; index <= sets; index += 1) {
        await insertStrengthSet(db, {
          id: createId(),
          workoutItemId: item.id,
          setIndex: index,
          setType: 'WORKING',
          planWeightKg: planItem.planParams.weightKg,
          planMinReps: planItem.planParams.minReps,
          planMaxReps: planItem.planParams.maxReps,
          actualWeightKg: planItem.planParams.weightKg,
          actualReps: planItem.planParams.minReps,
          weightOrigin: planItem.planParams.weightKg === null ? 'ABSENT' : 'FROM_PLAN',
          repsOrigin: 'FROM_PLAN',
          weightAccountingMode:
            planItem.planParams.dumbbellWeightMode === 'per_dumbbell'
              ? 'PER_DUMBBELL'
              : planItem.planParams.dumbbellWeightMode === 'pair_total'
                ? 'PAIR_TOTAL'
                : 'UNSUPPORTED',
          implementCount:
            planItem.planParams.dumbbellWeightMode === 'per_dumbbell' ||
            planItem.planParams.dumbbellWeightMode === 'pair_total'
              ? 2
              : null,
          side: null,
          rir: null,
          rirIsFourPlus: false,
          subjectiveEffort: null,
          status: 'PLANNED',
          equipmentId: planItem.equipmentId,
          equipmentSnapshotJson: planItem.equipmentSnapshotJson,
          performedAt: null,
          comment: null,
          createdAt: input.now,
          updatedAt: input.now,
        });
      }
    }
  }

  return created;
}
