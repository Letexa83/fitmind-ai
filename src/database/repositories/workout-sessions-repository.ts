import type { SQLiteDatabase } from 'expo-sqlite';

import { parseJsonValue, parseStoredRow, toDbFlag } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import { OPEN_WORKOUT_SESSION_STATUSES } from '@/domain/workout/constants';
import { openGuardForStatus } from '@/domain/workout/lifecycle';
import {
  planSnapshotSchema,
  workoutSessionSchema,
  type WorkoutSession,
} from '@/domain/workout/schemas';

type WorkoutSessionRow = {
  id: string;
  scheduled_workout_id: string | null;
  program_id: string | null;
  program_version_id: string | null;
  planning_cycle_id: string | null;
  workout_template_id: string | null;
  logical_template_id: string | null;
  title: string;
  source: string;
  status: string;
  plan_snapshot_json: string;
  local_date: string;
  timezone: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  pause_duration_seconds: number | null;
  overall_difficulty: number | null;
  comments: string | null;
  early_end_reason: string | null;
  sequence_advanced: number;
  open_guard: number | null;
  created_at: string;
  updated_at: string;
};

export type WorkoutSessionListOptions = {
  fromLocalDate?: string;
  toLocalDate?: string;
  limit?: number;
};

function mapWorkoutSession(row: WorkoutSessionRow): WorkoutSession {
  return parseStoredRow(
    workoutSessionSchema,
    {
      id: row.id,
      scheduledWorkoutId: row.scheduled_workout_id,
      programId: row.program_id,
      programVersionId: row.program_version_id,
      planningCycleId: row.planning_cycle_id,
      workoutTemplateId: row.workout_template_id,
      logicalTemplateId: row.logical_template_id,
      title: row.title,
      source: row.source,
      status: row.status,
      planSnapshot: parseStoredRow(
        planSnapshotSchema,
        parseJsonValue(row.plan_snapshot_json, 'снимок плана тренировки'),
        'снимок плана тренировки',
      ),
      localDate: row.local_date,
      timezone: row.timezone,
      startedAt: row.started_at,
      endedAt: row.ended_at,
      durationSeconds: row.duration_seconds,
      pauseDurationSeconds: row.pause_duration_seconds,
      overallDifficulty: row.overall_difficulty,
      comments: row.comments,
      earlyEndReason: row.early_end_reason,
      sequenceAdvanced: row.sequence_advanced === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'тренировочная сессия',
  );
}

function sessionInsertParams(parsed: WorkoutSession): {
  openGuard: number | null;
  planSnapshotJson: string;
} {
  return {
    openGuard: openGuardForStatus(parsed.status),
    planSnapshotJson: JSON.stringify(parsed.planSnapshot),
  };
}

export async function getWorkoutSession(
  db: SQLiteDatabase,
  id: string,
): Promise<WorkoutSession | null> {
  const row = await db.getFirstAsync<WorkoutSessionRow>(
    'SELECT * FROM workout_sessions WHERE id = ? LIMIT 1',
    id,
  );
  return row ? mapWorkoutSession(row) : null;
}

/** Не более одной открытой сессии (IN_PROGRESS / PAUSED). */
export async function findOpenWorkoutSession(db: SQLiteDatabase): Promise<WorkoutSession | null> {
  const row = await db.getFirstAsync<WorkoutSessionRow>(
    `SELECT * FROM workout_sessions
     WHERE status IN (${OPEN_WORKOUT_SESSION_STATUSES.map(() => '?').join(', ')})
     LIMIT 1`,
    ...OPEN_WORKOUT_SESSION_STATUSES,
  );
  return row ? mapWorkoutSession(row) : null;
}

/** Активная или завершённая сессия по слоту расписания (не DISCARDED). */
export async function findActiveSessionByScheduledWorkoutId(
  db: SQLiteDatabase,
  scheduledWorkoutId: string,
): Promise<WorkoutSession | null> {
  const row = await db.getFirstAsync<WorkoutSessionRow>(
    `SELECT * FROM workout_sessions
     WHERE scheduled_workout_id = ? AND status != 'DISCARDED'
     LIMIT 1`,
    scheduledWorkoutId,
  );
  return row ? mapWorkoutSession(row) : null;
}

export async function listWorkoutSessions(
  db: SQLiteDatabase,
  options: WorkoutSessionListOptions = {},
): Promise<WorkoutSession[]> {
  const params: (string | number)[] = [];
  const clauses: string[] = [];

  if (options.fromLocalDate) {
    clauses.push('local_date >= ?');
    params.push(options.fromLocalDate);
  }
  if (options.toLocalDate) {
    clauses.push('local_date <= ?');
    params.push(options.toLocalDate);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limitClause =
    options.limit !== undefined && options.limit > 0 ? `LIMIT ${Math.floor(options.limit)}` : '';

  const rows = await db.getAllAsync<WorkoutSessionRow>(
    `SELECT * FROM workout_sessions
     ${where}
     ORDER BY started_at DESC, created_at DESC
     ${limitClause}`,
    ...params,
  );
  return rows.map(mapWorkoutSession);
}

export async function insertWorkoutSession(
  db: SQLiteDatabase,
  session: WorkoutSession,
): Promise<WorkoutSession> {
  const parsed = workoutSessionSchema.parse(session);
  const { openGuard, planSnapshotJson } = sessionInsertParams(parsed);

  try {
    await db.runAsync(
      `INSERT INTO workout_sessions (
        id, scheduled_workout_id, program_id, program_version_id, planning_cycle_id,
        workout_template_id, logical_template_id, title, source, status, plan_snapshot_json,
        local_date, timezone, started_at, ended_at, duration_seconds, pause_duration_seconds,
        overall_difficulty, comments, early_end_reason, sequence_advanced, open_guard,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      parsed.id,
      parsed.scheduledWorkoutId,
      parsed.programId,
      parsed.programVersionId,
      parsed.planningCycleId,
      parsed.workoutTemplateId,
      parsed.logicalTemplateId,
      parsed.title,
      parsed.source,
      parsed.status,
      planSnapshotJson,
      parsed.localDate,
      parsed.timezone,
      parsed.startedAt,
      parsed.endedAt,
      parsed.durationSeconds,
      parsed.pauseDurationSeconds,
      parsed.overallDifficulty,
      parsed.comments,
      parsed.earlyEndReason,
      toDbFlag(parsed.sequenceAdvanced),
      openGuard,
      parsed.createdAt,
      parsed.updatedAt,
    );
  } catch (error) {
    rethrowConstraint(
      error,
      'Не удалось начать тренировку: уже есть открытая сессия или активная запись по этому слоту расписания.',
    );
  }

  return parsed;
}

export async function updateWorkoutSession(
  db: SQLiteDatabase,
  session: WorkoutSession,
): Promise<WorkoutSession> {
  const parsed = workoutSessionSchema.parse(session);
  const current = await getWorkoutSession(db, parsed.id);
  if (!current) {
    throw new Error('Тренировочная сессия не найдена.');
  }
  if (current.createdAt !== parsed.createdAt) {
    throw new Error('Дату создания сессии менять нельзя.');
  }
  // Снимок плана неизменяем после создания сессии.
  const locked = { ...parsed, planSnapshot: current.planSnapshot };
  const openGuard = openGuardForStatus(locked.status);

  try {
    await db.runAsync(
      `UPDATE workout_sessions SET
        scheduled_workout_id = ?, program_id = ?, program_version_id = ?, planning_cycle_id = ?,
        workout_template_id = ?, logical_template_id = ?, title = ?, source = ?, status = ?,
        local_date = ?, timezone = ?, started_at = ?, ended_at = ?,
        duration_seconds = ?, pause_duration_seconds = ?, overall_difficulty = ?, comments = ?,
        early_end_reason = ?, sequence_advanced = ?, open_guard = ?, updated_at = ?
      WHERE id = ?`,
      locked.scheduledWorkoutId,
      locked.programId,
      locked.programVersionId,
      locked.planningCycleId,
      locked.workoutTemplateId,
      locked.logicalTemplateId,
      locked.title,
      locked.source,
      locked.status,
      locked.localDate,
      locked.timezone,
      locked.startedAt,
      locked.endedAt,
      locked.durationSeconds,
      locked.pauseDurationSeconds,
      locked.overallDifficulty,
      locked.comments,
      locked.earlyEndReason,
      toDbFlag(locked.sequenceAdvanced),
      openGuard,
      locked.updatedAt,
      locked.id,
    );
  } catch (error) {
    rethrowConstraint(
      error,
      'Не удалось сохранить сессию: конфликт открытой тренировки или слота расписания.',
    );
  }

  return locked;
}

/** Подтверждённые подходы и кардиоблоки по элементам сессии. */
export async function countConfirmedResults(db: SQLiteDatabase, sessionId: string): Promise<number> {
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT (
      (SELECT COUNT(*) FROM strength_sets ss
       INNER JOIN workout_items wi ON wi.id = ss.workout_item_id
       WHERE wi.workout_session_id = ? AND ss.status = 'CONFIRMED')
      +
      (SELECT COUNT(*) FROM cardio_sessions cs
       INNER JOIN workout_items wi ON wi.id = cs.workout_item_id
       WHERE wi.workout_session_id = ? AND cs.status = 'CONFIRMED')
    ) AS total`,
    sessionId,
    sessionId,
  );
  return row?.total ?? 0;
}