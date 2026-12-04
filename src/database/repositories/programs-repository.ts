import type { SQLiteDatabase } from 'expo-sqlite';

import { programSchema, type Program } from '@/domain/programs/schemas';
import { parseStoredRow, toDbFlag } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';

type ProgramRow = {
  id: string;
  name: string;
  description: string | null;
  goal: string | null;
  start_date: string | null;
  cycle_length_weeks: number | null;
  duration_days: number | null;
  schedule_mode: string;
  target_workouts_per_week: number;
  sequence_position: number;
  is_active: number;
  is_archived: number;
  created_at: string;
  updated_at: string;
};

export type ProgramListOptions = {
  includeArchived?: boolean;
};

function mapProgram(row: ProgramRow): Program {
  return parseStoredRow(
    programSchema,
    {
      id: row.id,
      name: row.name,
      description: row.description,
      goal: row.goal,
      startDate: row.start_date,
      cycleLengthWeeks: row.cycle_length_weeks,
      durationDays: row.duration_days,
      scheduleMode: row.schedule_mode,
      targetWorkoutsPerWeek: row.target_workouts_per_week,
      sequencePosition: row.sequence_position,
      isActive: row.is_active === 1,
      isArchived: row.is_archived === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'программа',
  );
}

export async function getProgram(db: SQLiteDatabase, id: string): Promise<Program | null> {
  const row = await db.getFirstAsync<ProgramRow>('SELECT * FROM programs WHERE id = ? LIMIT 1', id);
  return row ? mapProgram(row) : null;
}

export async function getActiveProgram(db: SQLiteDatabase): Promise<Program | null> {
  const row = await db.getFirstAsync<ProgramRow>(
    'SELECT * FROM programs WHERE is_active = 1 LIMIT 1',
  );
  return row ? mapProgram(row) : null;
}

export async function listPrograms(
  db: SQLiteDatabase,
  options: ProgramListOptions = {},
): Promise<Program[]> {
  const where = options.includeArchived ? '' : 'WHERE is_archived = 0';
  const rows = await db.getAllAsync<ProgramRow>(
    `SELECT * FROM programs ${where} ORDER BY is_active DESC, name`,
  );
  return rows.map(mapProgram);
}

async function insertProgramRow(db: SQLiteDatabase, program: Program): Promise<void> {
  await db.runAsync(
    `INSERT INTO programs (
      id, name, description, goal, start_date, cycle_length_weeks, duration_days, schedule_mode,
      target_workouts_per_week, sequence_position, is_active, is_archived, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    program.id,
    program.name,
    program.description,
    program.goal,
    program.startDate,
    program.cycleLengthWeeks,
    program.durationDays,
    program.scheduleMode,
    program.targetWorkoutsPerWeek,
    program.sequencePosition,
    toDbFlag(program.isActive),
    toDbFlag(program.isArchived),
    program.createdAt,
    program.updatedAt,
  );
}

export async function insertProgram(db: SQLiteDatabase, program: Program): Promise<Program> {
  const parsed = programSchema.parse(program);
  if (parsed.isActive && parsed.isArchived) {
    throw new Error('Архивную программу нельзя сделать активной.');
  }

  try {
    await db.withTransactionAsync(async () => {
      if (parsed.isActive) {
        await db.runAsync(
          'UPDATE programs SET is_active = 0, updated_at = ? WHERE is_active = 1',
          parsed.updatedAt,
        );
      }
      await insertProgramRow(db, parsed);
    });
  } catch (error) {
    rethrowConstraint(error, 'Уже есть другая активная программа.');
  }

  return parsed;
}

export async function updateProgram(db: SQLiteDatabase, program: Program): Promise<Program> {
  const parsed = programSchema.parse(program);
  const current = await getProgram(db, parsed.id);
  if (!current) {
    throw new Error('Программа не найдена.');
  }
  if (current.isActive !== parsed.isActive) {
    throw new Error('Активную программу переключайте отдельным действием.');
  }
  if (current.createdAt !== parsed.createdAt) {
    throw new Error('Дату создания программы менять нельзя.');
  }
  if (parsed.isArchived && parsed.isActive) {
    throw new Error('Сначала снимите активность или архивируйте программу отдельным действием.');
  }

  await db.runAsync(
    `UPDATE programs SET
      name = ?, description = ?, goal = ?, start_date = ?, cycle_length_weeks = ?, duration_days = ?,
      schedule_mode = ?, target_workouts_per_week = ?, sequence_position = ?,
      is_archived = ?, updated_at = ?
    WHERE id = ?`,
    parsed.name,
    parsed.description,
    parsed.goal,
    parsed.startDate,
    parsed.cycleLengthWeeks,
    parsed.durationDays,
    parsed.scheduleMode,
    parsed.targetWorkoutsPerWeek,
    parsed.sequencePosition,
    toDbFlag(parsed.isArchived),
    parsed.updatedAt,
    parsed.id,
  );

  return parsed;
}

/** Снимает активность с остальных программ и включает выбранную. */
export async function setActiveProgram(
  db: SQLiteDatabase,
  programId: string,
  updatedAt: string,
): Promise<void> {
  const program = await getProgram(db, programId);
  if (!program) {
    throw new Error('Программа не найдена.');
  }
  if (program.isArchived) {
    throw new Error('Архивную программу нельзя сделать активной.');
  }

  try {
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        'UPDATE programs SET is_active = 0, updated_at = ? WHERE is_active = 1 AND id != ?',
        updatedAt,
        programId,
      );
      await db.runAsync(
        'UPDATE programs SET is_active = 1, updated_at = ? WHERE id = ?',
        updatedAt,
        programId,
      );
    });
  } catch (error) {
    rethrowConstraint(error, 'Не удалось переключить активную программу.');
  }
}

export async function setProgramArchived(
  db: SQLiteDatabase,
  programId: string,
  isArchived: boolean,
  updatedAt: string,
): Promise<void> {
  const program = await getProgram(db, programId);
  if (!program) {
    throw new Error('Программа не найдена.');
  }

  await db.runAsync(
    `UPDATE programs SET
      is_archived = ?,
      is_active = CASE WHEN ? = 1 THEN 0 ELSE is_active END,
      updated_at = ?
    WHERE id = ?`,
    toDbFlag(isArchived),
    toDbFlag(isArchived),
    updatedAt,
    programId,
  );
}
