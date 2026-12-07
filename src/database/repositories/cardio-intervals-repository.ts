import type { SQLiteDatabase } from 'expo-sqlite';

import { parseStoredRow } from '@/database/repositories/row-parse';
import { cardioIntervalSchema, type CardioInterval } from '@/domain/workout/schemas';

type CardioIntervalRow = {
  id: string;
  cardio_session_id: string;
  sort_order: number;
  title: string | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  stroke: string | null;
  intensity: number | null;
  fatigue: number | null;
  comment: string | null;
  created_at: string;
  updated_at: string;
};

function mapInterval(row: CardioIntervalRow): CardioInterval {
  return parseStoredRow(
    cardioIntervalSchema,
    {
      id: row.id,
      cardioSessionId: row.cardio_session_id,
      sortOrder: row.sort_order,
      title: row.title,
      distanceMeters: row.distance_meters,
      durationSeconds: row.duration_seconds,
      stroke: row.stroke,
      intensity: row.intensity,
      fatigue: row.fatigue,
      comment: row.comment,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'кардиосегмент',
  );
}

export async function listCardioIntervalsBySession(
  db: SQLiteDatabase,
  cardioSessionId: string,
): Promise<CardioInterval[]> {
  const rows = await db.getAllAsync<CardioIntervalRow>(
    `SELECT * FROM cardio_intervals
     WHERE cardio_session_id = ?
     ORDER BY sort_order ASC, created_at ASC`,
    cardioSessionId,
  );
  return rows.map(mapInterval);
}

export async function insertCardioInterval(
  db: SQLiteDatabase,
  interval: CardioInterval,
): Promise<CardioInterval> {
  const parsed = cardioIntervalSchema.parse(interval);
  await db.runAsync(
    `INSERT INTO cardio_intervals (
      id, cardio_session_id, sort_order, title, distance_meters, duration_seconds,
      stroke, intensity, fatigue, comment, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    parsed.id,
    parsed.cardioSessionId,
    parsed.sortOrder,
    parsed.title,
    parsed.distanceMeters,
    parsed.durationSeconds,
    parsed.stroke,
    parsed.intensity,
    parsed.fatigue,
    parsed.comment,
    parsed.createdAt,
    parsed.updatedAt,
  );
  return parsed;
}

export async function updateCardioInterval(
  db: SQLiteDatabase,
  interval: CardioInterval,
): Promise<CardioInterval> {
  const parsed = cardioIntervalSchema.parse(interval);
  await db.runAsync(
    `UPDATE cardio_intervals SET
      sort_order = ?, title = ?, distance_meters = ?, duration_seconds = ?,
      stroke = ?, intensity = ?, fatigue = ?, comment = ?, updated_at = ?
     WHERE id = ?`,
    parsed.sortOrder,
    parsed.title,
    parsed.distanceMeters,
    parsed.durationSeconds,
    parsed.stroke,
    parsed.intensity,
    parsed.fatigue,
    parsed.comment,
    parsed.updatedAt,
    parsed.id,
  );
  return parsed;
}

export async function deleteCardioInterval(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM cardio_intervals WHERE id = ?', id);
}

export async function deleteCardioIntervalsBySession(
  db: SQLiteDatabase,
  cardioSessionId: string,
): Promise<void> {
  await db.runAsync('DELETE FROM cardio_intervals WHERE cardio_session_id = ?', cardioSessionId);
}
