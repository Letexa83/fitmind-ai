import type { SQLiteDatabase } from 'expo-sqlite';

import { getProgram } from '@/database/repositories/programs-repository';
import { getProgramVersion } from '@/database/repositories/program-versions-repository';
import { parseStoredRow, toDbFlag } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import { getWorkoutTemplate } from '@/database/repositories/workout-templates-repository';
import {
  scheduledWorkoutSchema,
  type ScheduledWorkout,
} from '@/domain/schedule/schemas';

type ScheduledWorkoutRow = {
  id: string;
  program_id: string;
  program_version_id: string;
  template_id: string;
  logical_template_id: string;
  local_date: string;
  original_local_date: string;
  status: string;
  is_rescheduled: number;
  origin: string;
  sequence_index: number | null;
  schedule_occurrence_key: string;
  timezone: string | null;
  created_at: string;
  updated_at: string;
};

export type ScheduledWorkoutListOptions = {
  programId?: string;
  fromLocalDate: string;
  toLocalDate: string;
  statuses?: readonly string[];
};

function mapScheduledWorkout(row: ScheduledWorkoutRow): ScheduledWorkout {
  return parseStoredRow(
    scheduledWorkoutSchema,
    {
      id: row.id,
      programId: row.program_id,
      programVersionId: row.program_version_id,
      templateId: row.template_id,
      logicalTemplateId: row.logical_template_id,
      localDate: row.local_date,
      originalLocalDate: row.original_local_date,
      status: row.status,
      isRescheduled: row.is_rescheduled === 1,
      origin: row.origin,
      sequenceIndex: row.sequence_index,
      scheduleOccurrenceKey: row.schedule_occurrence_key,
      timezone: row.timezone ?? 'local',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'запланированная тренировка',
  );
}

async function assertScheduledLinks(db: SQLiteDatabase, workout: ScheduledWorkout): Promise<void> {
  const program = await getProgram(db, workout.programId);
  if (!program) {
    throw new Error('Программа для расписания не найдена.');
  }

  const version = await getProgramVersion(db, workout.programVersionId);
  if (!version || version.programId !== workout.programId) {
    throw new Error('Версия не относится к выбранной программе.');
  }
  if (version.status !== 'published') {
    throw new Error('Планировать тренировку можно только по опубликованной версии программы.');
  }

  const template = await getWorkoutTemplate(db, workout.templateId);
  if (!template) {
    throw new Error('День программы для расписания не найден.');
  }
  if (template.programVersionId !== workout.programVersionId) {
    throw new Error('День программы относится к другой версии.');
  }
  if (template.logicalTemplateId !== workout.logicalTemplateId) {
    throw new Error('День программы не совпадает со стабильным идентификатором.');
  }
}

export async function getScheduledWorkout(
  db: SQLiteDatabase,
  id: string,
): Promise<ScheduledWorkout | null> {
  const row = await db.getFirstAsync<ScheduledWorkoutRow>(
    'SELECT * FROM scheduled_workouts WHERE id = ? LIMIT 1',
    id,
  );
  return row ? mapScheduledWorkout(row) : null;
}

export async function getScheduledWorkoutByOccurrenceKey(
  db: SQLiteDatabase,
  scheduleOccurrenceKey: string,
): Promise<ScheduledWorkout | null> {
  const row = await db.getFirstAsync<ScheduledWorkoutRow>(
    'SELECT * FROM scheduled_workouts WHERE schedule_occurrence_key = ? LIMIT 1',
    scheduleOccurrenceKey,
  );
  return row ? mapScheduledWorkout(row) : null;
}

export async function listScheduledOccurrenceKeys(
  db: SQLiteDatabase,
  programId: string,
): Promise<string[]> {
  const rows = await db.getAllAsync<{ schedule_occurrence_key: string }>(
    'SELECT schedule_occurrence_key FROM scheduled_workouts WHERE program_id = ?',
    programId,
  );
  return rows.map((row) => row.schedule_occurrence_key);
}

export async function listScheduledWorkoutsByProgram(
  db: SQLiteDatabase,
  programId: string,
): Promise<ScheduledWorkout[]> {
  const rows = await db.getAllAsync<ScheduledWorkoutRow>(
    `SELECT * FROM scheduled_workouts
     WHERE program_id = ?
     ORDER BY local_date ASC, created_at ASC`,
    programId,
  );
  return rows.map(mapScheduledWorkout);
}

export async function countFuturePlannedWorkouts(
  db: SQLiteDatabase,
  programId: string,
  fromLocalDate: string,
): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM scheduled_workouts
     WHERE program_id = ? AND status = 'PLANNED' AND local_date >= ?`,
    programId,
    fromLocalDate,
  );
  return row?.count ?? 0;
}

export async function countFutureExcludedWorkouts(
  db: SQLiteDatabase,
  programId: string,
  fromLocalDate: string,
): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM scheduled_workouts
     WHERE program_id = ? AND status = 'EXCLUDED_FROM_PLAN' AND local_date >= ?`,
    programId,
    fromLocalDate,
  );
  return row?.count ?? 0;
}

/** Запланированные тренировки строго раньше указанной локальной даты. */
export async function listPlannedScheduledWorkoutsBefore(
  db: SQLiteDatabase,
  beforeLocalDate: string,
): Promise<ScheduledWorkout[]> {
  const rows = await db.getAllAsync<ScheduledWorkoutRow>(
    `SELECT * FROM scheduled_workouts
     WHERE status = 'PLANNED' AND local_date < ?
     ORDER BY local_date ASC, created_at ASC`,
    beforeLocalDate,
  );
  return rows.map(mapScheduledWorkout);
}

export async function listScheduledWorkouts(
  db: SQLiteDatabase,
  options: ScheduledWorkoutListOptions,
): Promise<ScheduledWorkout[]> {
  const params: string[] = [options.fromLocalDate, options.toLocalDate];
  let programClause = '';
  if (options.programId) {
    programClause = 'AND program_id = ?';
    params.push(options.programId);
  }
  let statusClause = '';
  if (options.statuses && options.statuses.length > 0) {
    statusClause = `AND status IN (${options.statuses.map(() => '?').join(', ')})`;
    params.push(...options.statuses);
  }

  const rows = await db.getAllAsync<ScheduledWorkoutRow>(
    `SELECT * FROM scheduled_workouts
     WHERE local_date >= ? AND local_date <= ?
     ${programClause}
     ${statusClause}
     ORDER BY local_date ASC, created_at ASC`,
    ...params,
  );
  return rows.map(mapScheduledWorkout);
}

export async function insertScheduledWorkout(
  db: SQLiteDatabase,
  workout: ScheduledWorkout,
): Promise<ScheduledWorkout> {
  const parsed = scheduledWorkoutSchema.parse(workout);
  await assertScheduledLinks(db, parsed);

  try {
    await db.runAsync(
      `INSERT INTO scheduled_workouts (
        id, program_id, program_version_id, template_id, logical_template_id,
        local_date, original_local_date, status, is_rescheduled, origin, sequence_index,
        schedule_occurrence_key, timezone, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      parsed.id,
      parsed.programId,
      parsed.programVersionId,
      parsed.templateId,
      parsed.logicalTemplateId,
      parsed.localDate,
      parsed.originalLocalDate,
      parsed.status,
      toDbFlag(parsed.isRescheduled),
      parsed.origin,
      parsed.sequenceIndex,
      parsed.scheduleOccurrenceKey,
      parsed.timezone,
      parsed.createdAt,
      parsed.updatedAt,
    );
  } catch (error) {
    rethrowConstraint(
      error,
      'Такая тренировка уже есть в календаре. Повторно создавать слот нельзя.',
    );
  }

  return parsed;
}

export async function updateScheduledWorkout(
  db: SQLiteDatabase,
  workout: ScheduledWorkout,
): Promise<ScheduledWorkout> {
  const parsed = scheduledWorkoutSchema.parse(workout);
  const current = await getScheduledWorkout(db, parsed.id);
  if (!current) {
    throw new Error('Запланированная тренировка не найдена.');
  }
  if (current.programId !== parsed.programId) {
    throw new Error('Программу у запланированной тренировки менять нельзя.');
  }
  if (current.origin !== parsed.origin) {
    throw new Error('Источник слота расписания менять нельзя.');
  }
  if (current.originalLocalDate !== parsed.originalLocalDate) {
    throw new Error('Исходную дату слота менять нельзя.');
  }
  if (current.scheduleOccurrenceKey !== parsed.scheduleOccurrenceKey) {
    throw new Error('Ключ слота расписания менять нельзя.');
  }
  if (current.createdAt !== parsed.createdAt) {
    throw new Error('Дату создания слота менять нельзя.');
  }

  await assertScheduledLinks(db, parsed);
  await db.runAsync(
    `UPDATE scheduled_workouts SET
      program_version_id = ?, template_id = ?, logical_template_id = ?, local_date = ?,
      status = ?, is_rescheduled = ?, sequence_index = ?, timezone = ?, updated_at = ?
    WHERE id = ?`,
    parsed.programVersionId,
    parsed.templateId,
    parsed.logicalTemplateId,
    parsed.localDate,
    parsed.status,
    toDbFlag(parsed.isRescheduled),
    parsed.sequenceIndex,
    parsed.timezone,
    parsed.updatedAt,
    parsed.id,
  );
  return parsed;
}

export async function deleteScheduledWorkout(
  db: SQLiteDatabase,
  id: string,
): Promise<void> {
  await db.runAsync('DELETE FROM workout_schedule_event_reasons WHERE event_id IN (SELECT id FROM workout_schedule_events WHERE scheduled_workout_id = ?)', id);
  await db.runAsync('DELETE FROM workout_schedule_events WHERE scheduled_workout_id = ?', id);
  await db.runAsync('DELETE FROM scheduled_workouts WHERE id = ?', id);
}
