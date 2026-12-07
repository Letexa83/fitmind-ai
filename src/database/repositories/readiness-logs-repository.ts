import type { SQLiteDatabase } from 'expo-sqlite';

import {
  readinessLogSchema,
  type ReadinessDraft,
  type ReadinessLog,
  type ReadinessPhase,
} from '@/domain/workout/readiness';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

type Row = {
  id: string;
  workout_session_id: string;
  phase: string;
  sleep_hours: number | null;
  sleep_quality: number | null;
  energy_level: number | null;
  muscle_fatigue: number | null;
  has_pain: number | null;
  pain_location: string | null;
  overall_feeling: number | null;
  comment: string | null;
  created_at: string;
  updated_at: string;
};

function mapRow(row: Row): ReadinessLog {
  return readinessLogSchema.parse({
    id: row.id,
    workoutSessionId: row.workout_session_id,
    phase: row.phase,
    sleepHours: row.sleep_hours,
    sleepQuality: row.sleep_quality,
    energyLevel: row.energy_level,
    muscleFatigue: row.muscle_fatigue,
    hasPain: row.has_pain === null ? null : row.has_pain === 1,
    painLocation: row.pain_location,
    overallFeeling: row.overall_feeling,
    comment: row.comment,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

export async function getReadinessLog(
  db: SQLiteDatabase,
  sessionId: string,
  phase: ReadinessPhase,
): Promise<ReadinessLog | null> {
  const row = await db.getFirstAsync<Row>(
    `SELECT * FROM readiness_logs
     WHERE workout_session_id = ? AND phase = ?
     LIMIT 1`,
    sessionId,
    phase,
  );
  return row ? mapRow(row) : null;
}

/**
 * Идемпотентный upsert по (session_id, phase).
 * Не подставляет «средние» значения — только то, что передано в draft.
 */
export async function upsertReadinessLog(
  db: SQLiteDatabase,
  input: {
    sessionId: string;
    phase: ReadinessPhase;
    draft: ReadinessDraft;
    now?: string;
  },
): Promise<ReadinessLog> {
  const now = input.now ?? nowIsoUtc();
  const existing = await getReadinessLog(db, input.sessionId, input.phase);
  const id = existing?.id ?? createId();
  const createdAt = existing?.createdAt ?? now;
  const painLocation = input.draft.painLocation.trim() || null;
  const comment = input.draft.comment.trim() || null;
  const hasPain =
    input.draft.hasPain === null ? null : input.draft.hasPain ? 1 : 0;

  await db.runAsync(
    `INSERT INTO readiness_logs (
       id, workout_session_id, phase, sleep_hours, sleep_quality, energy_level,
       muscle_fatigue, has_pain, pain_location, overall_feeling, comment,
       created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(workout_session_id, phase) DO UPDATE SET
       sleep_hours = excluded.sleep_hours,
       sleep_quality = excluded.sleep_quality,
       energy_level = excluded.energy_level,
       muscle_fatigue = excluded.muscle_fatigue,
       has_pain = excluded.has_pain,
       pain_location = excluded.pain_location,
       overall_feeling = excluded.overall_feeling,
       comment = excluded.comment,
       updated_at = excluded.updated_at`,
    id,
    input.sessionId,
    input.phase,
    input.draft.sleepHours,
    input.draft.sleepQuality,
    input.draft.energyLevel,
    input.draft.muscleFatigue,
    hasPain,
    painLocation,
    input.draft.overallFeeling,
    comment,
    createdAt,
    now,
  );

  const saved = await getReadinessLog(db, input.sessionId, input.phase);
  if (!saved) {
    throw new Error('Не удалось сохранить оценку самочувствия.');
  }
  return saved;
}
