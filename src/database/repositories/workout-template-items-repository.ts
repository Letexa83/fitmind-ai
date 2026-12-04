import type { SQLiteDatabase } from 'expo-sqlite';

import { getEquipment } from '@/database/repositories/equipment-repository';
import { getExercise } from '@/database/repositories/exercises-repository';
import { assertProgramVersionIsDraft } from '@/database/repositories/program-version-guard';
import { parseJsonValue, parseStoredRow } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import {
  workoutTemplateItemSchema,
  type WorkoutTemplateItem,
} from '@/domain/programs/schemas';

type ItemRow = {
  id: string;
  template_id: string;
  program_version_id: string;
  logical_item_id: string;
  exercise_id: string;
  equipment_id: string | null;
  sort_order: number;
  load_kind: string;
  params_json: string;
  exercise_name_snapshot: string;
  exercise_category_snapshot: string;
  created_at: string;
  updated_at: string;
};

type ItemWriteOptions = {
  /** Копия снимка версии сохраняет архивные ссылки и старое название. */
  preserveSnapshot?: boolean;
  allowArchivedExerciseId?: string | null;
  allowArchivedEquipmentId?: string | null;
};

function mapItem(row: ItemRow): WorkoutTemplateItem {
  return parseStoredRow(
    workoutTemplateItemSchema,
    {
      id: row.id,
      templateId: row.template_id,
      logicalItemId: row.logical_item_id,
      exerciseId: row.exercise_id,
      equipmentId: row.equipment_id,
      sortOrder: row.sort_order,
      params: parseJsonValue(row.params_json, 'элемент программы'),
      exerciseNameSnapshot: row.exercise_name_snapshot,
      exerciseCategorySnapshot: row.exercise_category_snapshot,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'элемент программы',
  );
}

async function requireTemplateVersionId(db: SQLiteDatabase, templateId: string): Promise<string> {
  const row = await db.getFirstAsync<{ program_version_id: string }>(
    'SELECT program_version_id FROM workout_templates WHERE id = ? LIMIT 1',
    templateId,
  );
  if (!row) {
    throw new Error('Шаблон тренировочного дня не найден.');
  }
  return row.program_version_id;
}

async function assertItemReferences(
  db: SQLiteDatabase,
  item: WorkoutTemplateItem,
  options: ItemWriteOptions = {},
): Promise<string> {
  const versionId = await requireTemplateVersionId(db, item.templateId);
  const exercise = await getExercise(db, item.exerciseId);
  if (!exercise) {
    throw new Error('Упражнение для плана не найдено.');
  }
  const archivedExerciseAllowed =
    options.preserveSnapshot === true || options.allowArchivedExerciseId === exercise.id;
  if (exercise.isArchived && !archivedExerciseAllowed) {
    throw new Error('Архивное упражнение нельзя добавить в план.');
  }
  if (!options.preserveSnapshot) {
    if (
      item.exerciseNameSnapshot !== exercise.name ||
      item.exerciseCategorySnapshot !== exercise.category
    ) {
      throw new Error('Снимок упражнения не совпадает со справочником. Обновите элемент.');
    }
    if (exercise.loadKind !== item.params.kind) {
      throw new Error('Тип нагрузки в плане не совпадает с упражнением.');
    }
  }
  if (exercise.category === 'dumbbells' || item.exerciseCategorySnapshot === 'dumbbells') {
    if (item.params.kind !== 'strength' || item.params.dumbbellWeightMode === null) {
      throw new Error('Для гантелей укажите способ учёта веса в плане.');
    }
  } else if (item.params.kind === 'strength' && item.params.dumbbellWeightMode !== null) {
    throw new Error('Способ учёта веса гантелей применим только к упражнениям с гантелями.');
  }

  if (item.equipmentId) {
    const equipment = await getEquipment(db, item.equipmentId);
    if (!equipment) {
      throw new Error('Тренажёр для плана не найден.');
    }
    const archivedEquipmentAllowed =
      options.preserveSnapshot === true || options.allowArchivedEquipmentId === equipment.id;
    if (equipment.isArchived && !archivedEquipmentAllowed) {
      throw new Error('Архивный тренажёр нельзя выбрать в план.');
    }
  }

  return versionId;
}

export async function getWorkoutTemplateItem(
  db: SQLiteDatabase,
  id: string,
): Promise<WorkoutTemplateItem | null> {
  const row = await db.getFirstAsync<ItemRow>(
    'SELECT * FROM workout_template_items WHERE id = ? LIMIT 1',
    id,
  );
  return row ? mapItem(row) : null;
}

export async function listWorkoutTemplateItems(
  db: SQLiteDatabase,
  templateId: string,
): Promise<WorkoutTemplateItem[]> {
  const rows = await db.getAllAsync<ItemRow>(
    `SELECT * FROM workout_template_items
     WHERE template_id = ?
     ORDER BY sort_order ASC`,
    templateId,
  );
  return rows.map(mapItem);
}

export async function insertWorkoutTemplateItem(
  db: SQLiteDatabase,
  item: WorkoutTemplateItem,
  options: ItemWriteOptions = {},
): Promise<WorkoutTemplateItem> {
  const parsed = workoutTemplateItemSchema.parse(item);
  const versionId = await assertItemReferences(db, parsed, options);
  await assertProgramVersionIsDraft(db, versionId);

  try {
    await db.runAsync(
      `INSERT INTO workout_template_items (
        id, template_id, program_version_id, logical_item_id, exercise_id, equipment_id,
        sort_order, load_kind, params_json, exercise_name_snapshot, exercise_category_snapshot,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      parsed.id,
      parsed.templateId,
      versionId,
      parsed.logicalItemId,
      parsed.exerciseId,
      parsed.equipmentId,
      parsed.sortOrder,
      parsed.params.kind,
      JSON.stringify(parsed.params),
      parsed.exerciseNameSnapshot,
      parsed.exerciseCategorySnapshot,
      parsed.createdAt,
      parsed.updatedAt,
    );
  } catch (error) {
    rethrowConstraint(error, 'Такой элемент уже есть в этой версии программы.');
  }

  return parsed;
}

export async function updateWorkoutTemplateItem(
  db: SQLiteDatabase,
  item: WorkoutTemplateItem,
): Promise<WorkoutTemplateItem> {
  const parsed = workoutTemplateItemSchema.parse(item);
  const current = await getWorkoutTemplateItem(db, parsed.id);
  if (!current) {
    throw new Error('Элемент программы не найден.');
  }
  if (current.templateId !== parsed.templateId) {
    throw new Error('Элемент нельзя переносить в другой день.');
  }
  if (current.logicalItemId !== parsed.logicalItemId) {
    throw new Error('Стабильный идентификатор элемента менять нельзя.');
  }
  if (current.createdAt !== parsed.createdAt) {
    throw new Error('Дату создания элемента менять нельзя.');
  }

  const versionId = await assertItemReferences(db, parsed, {
    allowArchivedExerciseId: current.exerciseId,
    allowArchivedEquipmentId: current.equipmentId,
  });
  await assertProgramVersionIsDraft(db, versionId);

  await db.runAsync(
    `UPDATE workout_template_items SET
      exercise_id = ?, equipment_id = ?, sort_order = ?, load_kind = ?, params_json = ?,
      exercise_name_snapshot = ?, exercise_category_snapshot = ?, updated_at = ?
    WHERE id = ?`,
    parsed.exerciseId,
    parsed.equipmentId,
    parsed.sortOrder,
    parsed.params.kind,
    JSON.stringify(parsed.params),
    parsed.exerciseNameSnapshot,
    parsed.exerciseCategorySnapshot,
    parsed.updatedAt,
    parsed.id,
  );
  return parsed;
}

export async function deleteWorkoutTemplateItem(db: SQLiteDatabase, id: string): Promise<void> {
  const current = await getWorkoutTemplateItem(db, id);
  if (!current) {
    throw new Error('Элемент программы не найден.');
  }
  const versionId = await requireTemplateVersionId(db, current.templateId);
  await assertProgramVersionIsDraft(db, versionId);
  await db.runAsync('DELETE FROM workout_template_items WHERE id = ?', id);
}
