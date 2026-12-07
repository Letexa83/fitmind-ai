import type { SQLiteDatabase } from 'expo-sqlite';

import { parseStoredRow } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import { cardioSessionSchema, type CardioSession } from '@/domain/workout/schemas';

type CardioSessionRow = {
  id: string;
  workout_item_id: string;
  load_kind: string;
  plan_params_json: string | null;
  actual_params_json: string;
  totals_source: string;
  status: string;
  performed_at: string | null;
  comment: string | null;
  created_at: string;
  updated_at: string;
};

function mapCardioSession(row: CardioSessionRow): CardioSession {
  return parseStoredRow(
    cardioSessionSchema,
    {
      id: row.id,
      workoutItemId: row.workout_item_id,
      loadKind: row.load_kind,
      planParamsJson: row.plan_params_json,
      actualParamsJson: row.actual_params_json,
      totalsSource: row.totals_source,
      status: row.status,
      performedAt: row.performed_at,
      comment: row.comment,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'кардиосессия',
  );
}

export async function getCardioSession(
  db: SQLiteDatabase,
  id: string,
): Promise<CardioSession | null> {
  const row = await db.getFirstAsync<CardioSessionRow>(
    'SELECT * FROM cardio_sessions WHERE id = ?',
    id,
  );
  return row ? mapCardioSession(row) : null;
}

export async function getCardioSessionByWorkoutItem(
  db: SQLiteDatabase,
  workoutItemId: string,
): Promise<CardioSession | null> {
  const row = await db.getFirstAsync<CardioSessionRow>(
    'SELECT * FROM cardio_sessions WHERE workout_item_id = ?',
    workoutItemId,
  );
  return row ? mapCardioSession(row) : null;
}

export async function listConfirmedCardioBySession(
  db: SQLiteDatabase,
  workoutSessionId: string,
): Promise<CardioSession[]> {
  const rows = await db.getAllAsync<CardioSessionRow>(
    `SELECT cs.* FROM cardio_sessions cs
     INNER JOIN workout_items wi ON wi.id = cs.workout_item_id
     WHERE wi.workout_session_id = ? AND cs.status = 'CONFIRMED'
     ORDER BY wi.actual_sort_order ASC, cs.created_at ASC`,
    workoutSessionId,
  );
  return rows.map(mapCardioSession);
}

export async function insertCardioSession(
  db: SQLiteDatabase,
  session: CardioSession,
): Promise<CardioSession> {
  const parsed = cardioSessionSchema.parse(session);
  try {
    await db.runAsync(
      `INSERT INTO cardio_sessions (
        id, workout_item_id, load_kind, plan_params_json, actual_params_json,
        totals_source, status, performed_at, comment, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      parsed.id,
      parsed.workoutItemId,
      parsed.loadKind,
      parsed.planParamsJson,
      parsed.actualParamsJson,
      parsed.totalsSource,
      parsed.status,
      parsed.performedAt,
      parsed.comment,
      parsed.createdAt,
      parsed.updatedAt,
    );
  } catch (error) {
    rethrowConstraint(error, 'Не удалось создать кардиорезультат для упражнения.');
  }
  return parsed;
}

export async function updateCardioSession(
  db: SQLiteDatabase,
  session: CardioSession,
): Promise<CardioSession> {
  const parsed = cardioSessionSchema.parse(session);
  await db.runAsync(
    `UPDATE cardio_sessions SET
      load_kind = ?, plan_params_json = ?, actual_params_json = ?,
      totals_source = ?, status = ?, performed_at = ?, comment = ?, updated_at = ?
     WHERE id = ?`,
    parsed.loadKind,
    parsed.planParamsJson,
    parsed.actualParamsJson,
    parsed.totalsSource,
    parsed.status,
    parsed.performedAt,
    parsed.comment,
    parsed.updatedAt,
    parsed.id,
  );
  return parsed;
}

export async function deleteCardioSession(
  db: SQLiteDatabase,
  id: string,
): Promise<void> {
  await db.runAsync('DELETE FROM cardio_sessions WHERE id = ?', id);
}
