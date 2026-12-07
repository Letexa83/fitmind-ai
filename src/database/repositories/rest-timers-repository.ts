import type { SQLiteDatabase } from 'expo-sqlite';

import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { parseStoredRow } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import { REST_TIMER_STATUSES } from '@/domain/workout/constants';
import { restTimerSchema, type RestTimer } from '@/domain/workout/schemas';
import { nowIsoUtc } from '@/utils/datetime';

type RestTimerRow = {
  id: string;
  workout_session_id: string;
  strength_set_id: string | null;
  status: string;
  started_at: string | null;
  ends_at: string | null;
  remaining_ms_when_paused: number | null;
  duration_ms: number;
  updated_at: string;
};

const ACTIVE_REST_TIMER_STATUSES = ['RUNNING', 'PAUSED'] as const satisfies readonly (typeof REST_TIMER_STATUSES)[number][];

function mapRestTimer(row: RestTimerRow): RestTimer {
  return parseStoredRow(
    restTimerSchema,
    {
      id: row.id,
      workoutSessionId: row.workout_session_id,
      strengthSetId: row.strength_set_id,
      status: row.status,
      startedAt: row.started_at,
      endsAt: row.ends_at,
      remainingMsWhenPaused: row.remaining_ms_when_paused,
      durationMs: row.duration_ms,
      updatedAt: row.updated_at,
    },
    'таймер отдыха',
  );
}

function timerBindParams(parsed: RestTimer): (string | number | null)[] {
  return [
    parsed.id,
    parsed.workoutSessionId,
    parsed.strengthSetId,
    parsed.status,
    parsed.startedAt,
    parsed.endsAt,
    parsed.remainingMsWhenPaused,
    parsed.durationMs,
    parsed.updatedAt,
  ];
}

export async function getRestTimer(
  db: SQLiteDatabase,
  id: string,
): Promise<RestTimer | null> {
  const row = await db.getFirstAsync<RestTimerRow>(
    'SELECT * FROM rest_timers WHERE id = ? LIMIT 1',
    id,
  );
  return row ? mapRestTimer(row) : null;
}

export async function getActiveRestTimerForSession(
  db: SQLiteDatabase,
  workoutSessionId: string,
): Promise<RestTimer | null> {
  const row = await db.getFirstAsync<RestTimerRow>(
    `SELECT * FROM rest_timers
     WHERE workout_session_id = ?
       AND status IN (${ACTIVE_REST_TIMER_STATUSES.map(() => '?').join(', ')})
     LIMIT 1`,
    workoutSessionId,
    ...ACTIVE_REST_TIMER_STATUSES,
  );
  return row ? mapRestTimer(row) : null;
}

export async function upsertRestTimer(db: SQLiteDatabase, timer: RestTimer): Promise<RestTimer> {
  const parsed = restTimerSchema.parse(timer);
  const session = await getWorkoutSession(db, parsed.workoutSessionId);
  if (!session) {
    throw new Error('Тренировочная сессия для таймера отдыха не найдена.');
  }

  try {
    await db.runAsync(
      `INSERT INTO rest_timers (
        id, workout_session_id, strength_set_id, status, started_at, ends_at,
        remaining_ms_when_paused, duration_ms, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        workout_session_id = excluded.workout_session_id,
        strength_set_id = excluded.strength_set_id,
        status = excluded.status,
        started_at = excluded.started_at,
        ends_at = excluded.ends_at,
        remaining_ms_when_paused = excluded.remaining_ms_when_paused,
        duration_ms = excluded.duration_ms,
        updated_at = excluded.updated_at`,
      ...timerBindParams(parsed),
    );
  } catch (error) {
    rethrowConstraint(
      error,
      'Не удалось сохранить таймер отдыха: допускается только один активный таймер на сессию.',
    );
  }

  return parsed;
}

/** Отменяет RUNNING/PAUSED таймер сессии, если он есть. */
export async function cancelActiveRestTimerForSession(
  db: SQLiteDatabase,
  workoutSessionId: string,
): Promise<RestTimer | null> {
  const active = await getActiveRestTimerForSession(db, workoutSessionId);
  if (!active) {
    return null;
  }

  const cancelled = restTimerSchema.parse({
    ...active,
    status: 'CANCELLED',
    updatedAt: nowIsoUtc(),
  });

  await upsertRestTimer(db, cancelled);
  return cancelled;
}

/**
 * Снимает ссылку rest_timers → strength_sets перед удалением подхода.
 * Нужно для COMPLETED/CANCELLED таймеров: ON DELETE RESTRICT иначе блокирует DELETE.
 * Активный таймер по этому подходу отменяется.
 */
export async function detachRestTimersFromStrengthSet(
  db: SQLiteDatabase,
  strengthSetId: string,
): Promise<void> {
  const now = nowIsoUtc();
  await db.runAsync(
    `UPDATE rest_timers
     SET status = CASE
           WHEN status IN ('RUNNING', 'PAUSED') THEN 'CANCELLED'
           ELSE status
         END,
         strength_set_id = NULL,
         updated_at = ?
     WHERE strength_set_id = ?`,
    now,
    strengthSetId,
  );
}