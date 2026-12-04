import type { SQLiteDatabase } from 'expo-sqlite';

import { getExercise } from '@/database/repositories/exercises-repository';
import {
  deleteWorkoutTemplateItem,
  insertWorkoutTemplateItem,
  listWorkoutTemplateItems,
  updateWorkoutTemplateItem,
} from '@/database/repositories/workout-template-items-repository';
import {
  deleteWorkoutTemplate,
  getWorkoutTemplate,
  insertWorkoutTemplate,
  listWorkoutTemplates,
  updateWorkoutTemplate,
} from '@/database/repositories/workout-templates-repository';
import type { PlanLoadParams } from '@/domain/programs/load-params';
import type { WorkoutTemplate, WorkoutTemplateItem } from '@/domain/programs/schemas';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

export async function addProgramDay(
  db: SQLiteDatabase,
  programVersionId: string,
  input: { name: string; weekdays: readonly number[] },
): Promise<WorkoutTemplate> {
  const name = input.name.trim();
  if (name.length === 0) {
    throw new Error('Укажите название тренировочного дня.');
  }
  const existing = await listWorkoutTemplates(db, programVersionId);
  const now = nowIsoUtc();
  const id = createId();
  const weekdays = uniqueWeekdays(input.weekdays);
  return insertWorkoutTemplate(db, {
    id,
    programVersionId,
    logicalTemplateId: id,
    name,
    sortOrder: existing.length,
    weekdays,
    notes: null,
    createdAt: now,
    updatedAt: now,
  });
}

export async function renameProgramDay(
  db: SQLiteDatabase,
  templateId: string,
  name: string,
): Promise<WorkoutTemplate> {
  const template = await requireTemplate(db, templateId);
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    throw new Error('Укажите название тренировочного дня.');
  }
  return updateWorkoutTemplate(db, {
    ...template,
    name: trimmed,
    updatedAt: nowIsoUtc(),
  });
}

export async function assignTemplateWeekdays(
  db: SQLiteDatabase,
  templateId: string,
  weekdays: readonly number[],
): Promise<WorkoutTemplate> {
  const template = await requireTemplate(db, templateId);
  return updateWorkoutTemplate(db, {
    ...template,
    weekdays: uniqueWeekdays(weekdays),
    updatedAt: nowIsoUtc(),
  });
}

export async function removeProgramDay(db: SQLiteDatabase, templateId: string): Promise<void> {
  await deleteWorkoutTemplate(db, templateId);
}

export async function addExerciseToDraftDay(
  db: SQLiteDatabase,
  templateId: string,
  input: { exerciseId: string; equipmentId: string | null; params: PlanLoadParams },
): Promise<WorkoutTemplateItem> {
  const exercise = await getExercise(db, input.exerciseId);
  if (!exercise || exercise.isArchived) {
    throw new Error('Упражнение не найдено или находится в архиве.');
  }
  if (exercise.loadKind !== input.params.kind) {
    throw new Error('Тип нагрузки не совпадает с упражнением.');
  }
  if (input.params.kind === 'strength' && exercise.category === 'dumbbells') {
    if (input.params.dumbbellWeightMode === null) {
      throw new Error('Для гантелей укажите способ учёта веса.');
    }
  }

  const items = await listWorkoutTemplateItems(db, templateId);
  const now = nowIsoUtc();
  const id = createId();
  return insertWorkoutTemplateItem(db, {
    id,
    templateId,
    logicalItemId: id,
    exerciseId: exercise.id,
    equipmentId: input.equipmentId,
    sortOrder: items.length,
    params: input.params,
    exerciseNameSnapshot: exercise.name,
    exerciseCategorySnapshot: exercise.category,
    createdAt: now,
    updatedAt: now,
  });
}

export async function updateDraftDayItem(
  db: SQLiteDatabase,
  item: WorkoutTemplateItem,
  input: { equipmentId: string | null; params: PlanLoadParams },
): Promise<WorkoutTemplateItem> {
  const exercise = await getExercise(db, item.exerciseId);
  if (!exercise) {
    throw new Error('Упражнение для элемента программы не найдено.');
  }
  if (exercise.loadKind !== input.params.kind) {
    throw new Error('Тип нагрузки не совпадает с упражнением.');
  }
  return updateWorkoutTemplateItem(db, {
    ...item,
    equipmentId: input.equipmentId,
    params: input.params,
    exerciseNameSnapshot: exercise.name,
    exerciseCategorySnapshot: exercise.category,
    updatedAt: nowIsoUtc(),
  });
}

export async function removeDraftDayItem(db: SQLiteDatabase, itemId: string): Promise<void> {
  await deleteWorkoutTemplateItem(db, itemId);
}

function uniqueWeekdays(weekdays: readonly number[]): number[] {
  const unique: number[] = [];
  for (const weekday of weekdays) {
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
      throw new Error('День недели указан неверно.');
    }
    if (!unique.includes(weekday)) {
      unique.push(weekday);
    }
  }
  return unique;
}

async function requireTemplate(db: SQLiteDatabase, templateId: string): Promise<WorkoutTemplate> {
  const template = await getWorkoutTemplate(db, templateId);
  if (!template) {
    throw new Error('День программы не найден.');
  }
  return template;
}
