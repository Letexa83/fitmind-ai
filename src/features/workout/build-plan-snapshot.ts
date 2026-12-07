import type { SQLiteDatabase } from 'expo-sqlite';

import { getEquipment } from '@/database/repositories/equipment-repository';
import { getExercise } from '@/database/repositories/exercises-repository';
import { getPlanningCycle } from '@/database/repositories/planning-cycles-repository';
import { getProgram } from '@/database/repositories/programs-repository';
import { getProgramVersion } from '@/database/repositories/program-versions-repository';
import { getScheduledWorkout } from '@/database/repositories/scheduled-workouts-repository';
import { listWorkoutTemplateItems } from '@/database/repositories/workout-template-items-repository';
import { getWorkoutTemplate } from '@/database/repositories/workout-templates-repository';
import { PLAN_SNAPSHOT_SCHEMA_VERSION } from '@/domain/workout/constants';
import {
  planSnapshotSchema,
  type PlanSnapshot,
  type PlanSnapshotItem,
} from '@/domain/workout/schemas';
import { nowIsoUtc } from '@/utils/datetime';

export async function buildPlanSnapshotForScheduledWorkout(
  db: SQLiteDatabase,
  scheduledWorkoutId: string,
  now = nowIsoUtc(),
): Promise<PlanSnapshot> {
  const scheduled = await getScheduledWorkout(db, scheduledWorkoutId);
  if (!scheduled) {
    throw new Error('Календарное событие не найдено.');
  }

  const [program, version, cycle, template] = await Promise.all([
    getProgram(db, scheduled.programId),
    getProgramVersion(db, scheduled.programVersionId),
    getPlanningCycle(db, scheduled.planningCycleId),
    getWorkoutTemplate(db, scheduled.templateId),
  ]);

  if (!program || !version || !cycle || !template) {
    throw new Error('Не удалось восстановить связи программы для снимка плана.');
  }

  if (template.programVersionId !== scheduled.programVersionId) {
    throw new Error('Шаблон не относится к версии программы календарного события.');
  }

  const templateItems = await listWorkoutTemplateItems(db, template.id);
  const items: PlanSnapshotItem[] = [];

  for (const item of templateItems) {
    const exercise = await getExercise(db, item.exerciseId);
    const equipment = item.equipmentId ? await getEquipment(db, item.equipmentId) : null;

    items.push({
      logicalItemId: item.logicalItemId,
      sourceTemplateItemId: item.id,
      exerciseId: item.exerciseId,
      equipmentId: item.equipmentId,
      exerciseName: item.exerciseNameSnapshot || exercise?.name || 'Упражнение недоступно',
      loadKind: item.params.kind,
      sortOrder: item.sortOrder,
      muscleGroupsJson: null,
      equipmentSnapshotJson: equipment
        ? JSON.stringify({
            id: equipment.id,
            name: equipment.name,
            weightMinKg: equipment.weightMinKg,
            weightMaxKg: equipment.weightMaxKg,
            weightStepKg: equipment.weightStepKg,
            availableWeightsKg: equipment.availableWeightsKg,
          })
        : item.equipmentId
          ? JSON.stringify({ id: item.equipmentId, unavailable: true })
          : null,
      planParams: item.params,
      notes: item.params.kind === 'strength' ? item.params.notes : item.params.notes,
    });
  }

  return planSnapshotSchema.parse({
    schemaVersion: PLAN_SNAPSHOT_SCHEMA_VERSION,
    capturedAt: now,
    programId: program.id,
    programName: program.name,
    programVersionId: version.id,
    programVersionNumber: version.versionNumber,
    planningCycleId: cycle.id,
    planningCycleNumber: cycle.cycleNumber,
    workoutTemplateId: template.id,
    logicalTemplateId: template.logicalTemplateId,
    templateName: template.name,
    scheduledWorkoutId: scheduled.id,
    scheduledLocalDate: scheduled.localDate,
    restPolicy: version.restPolicy,
    items,
  });
}

export function buildEmptyFreePlanSnapshot(now = nowIsoUtc()): PlanSnapshot {
  return planSnapshotSchema.parse({
    schemaVersion: PLAN_SNAPSHOT_SCHEMA_VERSION,
    capturedAt: now,
    programId: null,
    programName: null,
    programVersionId: null,
    programVersionNumber: null,
    planningCycleId: null,
    planningCycleNumber: null,
    workoutTemplateId: null,
    logicalTemplateId: null,
    templateName: null,
    scheduledWorkoutId: null,
    scheduledLocalDate: null,
    restPolicy: null,
    items: [],
  });
}
