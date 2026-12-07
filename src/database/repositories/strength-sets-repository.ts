import type { SQLiteDatabase } from 'expo-sqlite';

import { parseStoredRow, toDbFlag } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import { strengthSetSchema, type StrengthSet } from '@/domain/workout/schemas';

type StrengthSetRow = {
  id: string;
  workout_item_id: string;
  set_index: number;
  set_type: string;
  plan_weight_kg: number | null;
  plan_min_reps: number | null;
  plan_max_reps: number | null;
  actual_weight_kg: number | null;
  actual_reps: number | null;
  weight_origin: string;
  reps_origin: string;
  weight_accounting_mode: string;
  implement_count: number | null;
  side: string | null;
  rir: number | null;
  rir_is_four_plus: number;
  subjective_effort: string | null;
  status: string;
  equipment_id: string | null;
  equipment_snapshot_json: string | null;
  performed_at: string | null;
  comment: string | null;
  created_at: string;
  updated_at: string;
};

function mapStrengthSet(row: StrengthSetRow): StrengthSet {
  return parseStoredRow(
    strengthSetSchema,
    {
      id: row.id,
      workoutItemId: row.workout_item_id,
      setIndex: row.set_index,
      setType: row.set_type,
      planWeightKg: row.plan_weight_kg,
      planMinReps: row.plan_min_reps,
      planMaxReps: row.plan_max_reps,
      actualWeightKg: row.actual_weight_kg,
      actualReps: row.actual_reps,
      weightOrigin: row.weight_origin,
      repsOrigin: row.reps_origin,
      weightAccountingMode: row.weight_accounting_mode,
      implementCount: row.implement_count,
      side: row.side,
      rir: row.rir,
      rirIsFourPlus: row.rir_is_four_plus === 1,
      subjectiveEffort: row.subjective_effort,
      status: row.status,
      equipmentId: row.equipment_id,
      equipmentSnapshotJson: row.equipment_snapshot_json,
      performedAt: row.performed_at,
      comment: row.comment,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'силовой подход',
  );
}

function setBindParams(parsed: StrengthSet): (string | number | null)[] {
  return [
    parsed.id,
    parsed.workoutItemId,
    parsed.setIndex,
    parsed.setType,
    parsed.planWeightKg,
    parsed.planMinReps,
    parsed.planMaxReps,
    parsed.actualWeightKg,
    parsed.actualReps,
    parsed.weightOrigin,
    parsed.repsOrigin,
    parsed.weightAccountingMode,
    parsed.implementCount,
    parsed.side,
    parsed.rir,
    toDbFlag(parsed.rirIsFourPlus),
    parsed.subjectiveEffort,
    parsed.status,
    parsed.equipmentId,
    parsed.equipmentSnapshotJson,
    parsed.performedAt,
    parsed.comment,
    parsed.createdAt,
    parsed.updatedAt,
  ];
}

export async function getStrengthSet(
  db: SQLiteDatabase,
  id: string,
): Promise<StrengthSet | null> {
  const row = await db.getFirstAsync<StrengthSetRow>(
    'SELECT * FROM strength_sets WHERE id = ? LIMIT 1',
    id,
  );
  return row ? mapStrengthSet(row) : null;
}

export async function listStrengthSetsByWorkoutItem(
  db: SQLiteDatabase,
  workoutItemId: string,
): Promise<StrengthSet[]> {
  const rows = await db.getAllAsync<StrengthSetRow>(
    `SELECT * FROM strength_sets
     WHERE workout_item_id = ?
     ORDER BY set_index ASC`,
    workoutItemId,
  );
  return rows.map(mapStrengthSet);
}

export async function insertStrengthSet(
  db: SQLiteDatabase,
  set: StrengthSet,
): Promise<StrengthSet> {
  const parsed = strengthSetSchema.parse(set);

  try {
    await db.runAsync(
      `INSERT INTO strength_sets (
        id, workout_item_id, set_index, set_type, plan_weight_kg, plan_min_reps, plan_max_reps,
        actual_weight_kg, actual_reps, weight_origin, reps_origin, weight_accounting_mode,
        implement_count, side, rir, rir_is_four_plus, subjective_effort, status, equipment_id,
        equipment_snapshot_json, performed_at, comment, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...setBindParams(parsed),
    );
  } catch (error) {
    rethrowConstraint(error, 'Такой подход уже есть в этом упражнении.');
  }

  return parsed;
}

export async function updateStrengthSet(
  db: SQLiteDatabase,
  set: StrengthSet,
): Promise<StrengthSet> {
  const parsed = strengthSetSchema.parse(set);
  const current = await getStrengthSet(db, parsed.id);
  if (!current) {
    throw new Error('Силовой подход не найден.');
  }
  if (current.workoutItemId !== parsed.workoutItemId) {
    throw new Error('Подход нельзя переносить в другой элемент.');
  }
  if (current.setIndex !== parsed.setIndex) {
    throw new Error('Номер подхода менять нельзя.');
  }
  if (current.createdAt !== parsed.createdAt) {
    throw new Error('Дату создания подхода менять нельзя.');
  }

  await db.runAsync(
    `UPDATE strength_sets SET
      set_type = ?, plan_weight_kg = ?, plan_min_reps = ?, plan_max_reps = ?,
      actual_weight_kg = ?, actual_reps = ?, weight_origin = ?, reps_origin = ?,
      weight_accounting_mode = ?, implement_count = ?, side = ?, rir = ?, rir_is_four_plus = ?,
      subjective_effort = ?, status = ?, equipment_id = ?, equipment_snapshot_json = ?,
      performed_at = ?, comment = ?, updated_at = ?
    WHERE id = ?`,
    parsed.setType,
    parsed.planWeightKg,
    parsed.planMinReps,
    parsed.planMaxReps,
    parsed.actualWeightKg,
    parsed.actualReps,
    parsed.weightOrigin,
    parsed.repsOrigin,
    parsed.weightAccountingMode,
    parsed.implementCount,
    parsed.side,
    parsed.rir,
    toDbFlag(parsed.rirIsFourPlus),
    parsed.subjectiveEffort,
    parsed.status,
    parsed.equipmentId,
    parsed.equipmentSnapshotJson,
    parsed.performedAt,
    parsed.comment,
    parsed.updatedAt,
    parsed.id,
  );

  return parsed;
}

export async function deleteStrengthSet(db: SQLiteDatabase, id: string): Promise<void> {
  const current = await getStrengthSet(db, id);
  if (!current) {
    throw new Error('Силовой подход не найден.');
  }
  await db.runAsync('DELETE FROM strength_sets WHERE id = ?', id);
}

/**
 * После удаления подхода со сдвигом вниз: каждый k → k-1 в порядке возрастания.
 * Не использует временные индексы вне CHECK (1..100).
 * Порядок ASC гарантирует, что целевой слот уже свободен (UNIQUE).
 */
export async function shiftStrengthSetIndexesAfterDelete(
  db: SQLiteDatabase,
  input: {
    workoutItemId: string;
    deletedIndex: number;
    nowIso: string;
  },
): Promise<StrengthSet[]> {
  const sets = await listStrengthSetsByWorkoutItem(db, input.workoutItemId);
  const toShift = sets
    .filter((set) => set.setIndex > input.deletedIndex)
    .sort((a, b) => a.setIndex - b.setIndex);
  for (const set of toShift) {
    const nextIndex = set.setIndex - 1;
    if (nextIndex < 1 || nextIndex > 100) {
      throw new Error('Некорректный индекс подхода при перенумерации.');
    }
    await db.runAsync(
      'UPDATE strength_sets SET set_index = ?, updated_at = ? WHERE id = ?',
      nextIndex,
      input.nowIso,
      set.id,
    );
  }
  return listStrengthSetsByWorkoutItem(db, input.workoutItemId);
}