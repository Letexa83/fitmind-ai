import type { SQLiteDatabase } from 'expo-sqlite';

import { parseStoredRow } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import { workoutItemSchema, type WorkoutItem } from '@/domain/workout/schemas';

type WorkoutItemRow = {
  id: string;
  workout_session_id: string;
  exercise_id: string;
  equipment_id: string | null;
  source_template_item_id: string | null;
  logical_item_id: string;
  exercise_name_snapshot: string;
  load_kind: string;
  muscle_groups_json: string | null;
  equipment_snapshot_json: string | null;
  plan_params_json: string;
  actual_params_json: string | null;
  plan_sort_order: number;
  actual_sort_order: number;
  status: string;
  add_source: string;
  skip_or_replace_reason: string | null;
  comment: string | null;
  replaces_item_id: string | null;
  created_at: string;
  updated_at: string;
};

function mapWorkoutItem(row: WorkoutItemRow): WorkoutItem {
  return parseStoredRow(
    workoutItemSchema,
    {
      id: row.id,
      workoutSessionId: row.workout_session_id,
      exerciseId: row.exercise_id,
      equipmentId: row.equipment_id,
      sourceTemplateItemId: row.source_template_item_id,
      logicalItemId: row.logical_item_id,
      exerciseNameSnapshot: row.exercise_name_snapshot,
      loadKind: row.load_kind,
      muscleGroupsJson: row.muscle_groups_json,
      equipmentSnapshotJson: row.equipment_snapshot_json,
      planParamsJson: row.plan_params_json,
      actualParamsJson: row.actual_params_json,
      planSortOrder: row.plan_sort_order,
      actualSortOrder: row.actual_sort_order,
      status: row.status,
      addSource: row.add_source,
      skipOrReplaceReason: row.skip_or_replace_reason,
      comment: row.comment,
      replacesItemId: row.replaces_item_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'элемент тренировки',
  );
}

function itemBindParams(parsed: WorkoutItem): (string | number | null)[] {
  return [
    parsed.id,
    parsed.workoutSessionId,
    parsed.exerciseId,
    parsed.equipmentId,
    parsed.sourceTemplateItemId,
    parsed.logicalItemId,
    parsed.exerciseNameSnapshot,
    parsed.loadKind,
    parsed.muscleGroupsJson,
    parsed.equipmentSnapshotJson,
    parsed.planParamsJson,
    parsed.actualParamsJson,
    parsed.planSortOrder,
    parsed.actualSortOrder,
    parsed.status,
    parsed.addSource,
    parsed.skipOrReplaceReason,
    parsed.comment,
    parsed.replacesItemId,
    parsed.createdAt,
    parsed.updatedAt,
  ];
}

export async function getWorkoutItem(
  db: SQLiteDatabase,
  id: string,
): Promise<WorkoutItem | null> {
  const row = await db.getFirstAsync<WorkoutItemRow>(
    'SELECT * FROM workout_items WHERE id = ? LIMIT 1',
    id,
  );
  return row ? mapWorkoutItem(row) : null;
}

export async function listWorkoutItemsBySession(
  db: SQLiteDatabase,
  workoutSessionId: string,
): Promise<WorkoutItem[]> {
  const rows = await db.getAllAsync<WorkoutItemRow>(
    `SELECT * FROM workout_items
     WHERE workout_session_id = ?
     ORDER BY actual_sort_order ASC, created_at ASC`,
    workoutSessionId,
  );
  return rows.map(mapWorkoutItem);
}

export async function insertWorkoutItem(
  db: SQLiteDatabase,
  item: WorkoutItem,
): Promise<WorkoutItem> {
  const parsed = workoutItemSchema.parse(item);

  try {
    await db.runAsync(
      `INSERT INTO workout_items (
        id, workout_session_id, exercise_id, equipment_id, source_template_item_id,
        logical_item_id, exercise_name_snapshot, load_kind, muscle_groups_json,
        equipment_snapshot_json, plan_params_json, actual_params_json, plan_sort_order,
        actual_sort_order, status, add_source, skip_or_replace_reason, comment,
        replaces_item_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...itemBindParams(parsed),
    );
  } catch (error) {
    rethrowConstraint(error, 'Не удалось добавить элемент в тренировку.');
  }

  return parsed;
}

export async function deleteWorkoutItem(db: SQLiteDatabase, id: string): Promise<void> {
  const current = await getWorkoutItem(db, id);
  if (!current) {
    throw new Error('Элемент тренировки не найден.');
  }
  try {
    await db.runAsync('DELETE FROM workout_items WHERE id = ?', id);
  } catch (error) {
    rethrowConstraint(error, 'Не удалось удалить упражнение из тренировки.');
  }
}

export async function updateWorkoutItem(
  db: SQLiteDatabase,
  item: WorkoutItem,
): Promise<WorkoutItem> {
  const parsed = workoutItemSchema.parse(item);
  const current = await getWorkoutItem(db, parsed.id);
  if (!current) {
    throw new Error('Элемент тренировки не найден.');
  }
  if (current.workoutSessionId !== parsed.workoutSessionId) {
    throw new Error('Элемент нельзя переносить в другую сессию.');
  }
  if (current.logicalItemId !== parsed.logicalItemId) {
    throw new Error('Стабильный идентификатор элемента менять нельзя.');
  }
  if (current.createdAt !== parsed.createdAt) {
    throw new Error('Дату создания элемента менять нельзя.');
  }

  await db.runAsync(
    `UPDATE workout_items SET
      exercise_id = ?, equipment_id = ?, source_template_item_id = ?,
      exercise_name_snapshot = ?, load_kind = ?, muscle_groups_json = ?,
      equipment_snapshot_json = ?, plan_params_json = ?, actual_params_json = ?,
      plan_sort_order = ?, actual_sort_order = ?, status = ?, add_source = ?,
      skip_or_replace_reason = ?, comment = ?, replaces_item_id = ?, updated_at = ?
    WHERE id = ?`,
    parsed.exerciseId,
    parsed.equipmentId,
    parsed.sourceTemplateItemId,
    parsed.exerciseNameSnapshot,
    parsed.loadKind,
    parsed.muscleGroupsJson,
    parsed.equipmentSnapshotJson,
    parsed.planParamsJson,
    parsed.actualParamsJson,
    parsed.planSortOrder,
    parsed.actualSortOrder,
    parsed.status,
    parsed.addSource,
    parsed.skipOrReplaceReason,
    parsed.comment,
    parsed.replacesItemId,
    parsed.updatedAt,
    parsed.id,
  );

  return parsed;
}