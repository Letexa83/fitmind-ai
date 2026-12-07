import type { SQLiteDatabase } from 'expo-sqlite';

import {
  planningCycleSchema,
  type PlanningCycle,
} from '@/domain/planning/schemas';
import { parseStoredRow, toDbFlag } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';

type PlanningCycleRow = {
  id: string;
  program_id: string;
  source_program_version_id: string;
  cycle_number: number;
  start_date: string;
  end_date: string | null;
  duration_days: number | null;
  schedule_mode: string;
  schedule_snapshot_json: string;
  target_workouts_per_week: number;
  status: string;
  is_legacy: number;
  published_at: string | null;
  comment: string | null;
  created_at: string;
  updated_at: string;
};

function mapPlanningCycle(row: PlanningCycleRow): PlanningCycle {
  return parseStoredRow(
    planningCycleSchema,
    {
      id: row.id,
      programId: row.program_id,
      sourceProgramVersionId: row.source_program_version_id,
      cycleNumber: row.cycle_number,
      startDate: row.start_date,
      endDate: row.end_date,
      durationDays: row.duration_days,
      scheduleMode: row.schedule_mode,
      scheduleSnapshotJson: row.schedule_snapshot_json,
      targetWorkoutsPerWeek: row.target_workouts_per_week,
      status: row.status,
      isLegacy: row.is_legacy === 1,
      publishedAt: row.published_at,
      comment: row.comment,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'тренировочный цикл',
  );
}

export async function getPlanningCycle(
  db: SQLiteDatabase,
  id: string,
): Promise<PlanningCycle | null> {
  const row = await db.getFirstAsync<PlanningCycleRow>(
    'SELECT * FROM planning_cycles WHERE id = ? LIMIT 1',
    id,
  );
  return row ? mapPlanningCycle(row) : null;
}

export async function listPlanningCyclesByProgram(
  db: SQLiteDatabase,
  programId: string,
): Promise<PlanningCycle[]> {
  const rows = await db.getAllAsync<PlanningCycleRow>(
    `SELECT * FROM planning_cycles
     WHERE program_id = ?
     ORDER BY cycle_number ASC`,
    programId,
  );
  return rows.map(mapPlanningCycle);
}

export async function getLatestPlanningCycle(
  db: SQLiteDatabase,
  programId: string,
): Promise<PlanningCycle | null> {
  const row = await db.getFirstAsync<PlanningCycleRow>(
    `SELECT * FROM planning_cycles
     WHERE program_id = ?
     ORDER BY cycle_number DESC LIMIT 1`,
    programId,
  );
  return row ? mapPlanningCycle(row) : null;
}

export async function getNextCycleNumber(
  db: SQLiteDatabase,
  programId: string,
): Promise<number> {
  const row = await db.getFirstAsync<{ max_number: number | null }>(
    `SELECT MAX(cycle_number) AS max_number FROM planning_cycles WHERE program_id = ?`,
    programId,
  );
  return (row?.max_number ?? 0) + 1;
}

export async function listPlanningCyclesOverlappingDate(
  db: SQLiteDatabase,
  localDate: string,
): Promise<PlanningCycle[]> {
  const rows = await db.getAllAsync<PlanningCycleRow>(
    `SELECT * FROM planning_cycles
     WHERE start_date <= ?
       AND (end_date IS NULL OR end_date >= ?)
       AND status IN ('PLANNED', 'CURRENT')
     ORDER BY start_date ASC, cycle_number ASC`,
    localDate,
    localDate,
  );
  return rows.map(mapPlanningCycle);
}

export async function listAllActiveOrPlannedCycles(
  db: SQLiteDatabase,
): Promise<PlanningCycle[]> {
  const rows = await db.getAllAsync<PlanningCycleRow>(
    `SELECT * FROM planning_cycles
     WHERE status IN ('PLANNED', 'CURRENT')
     ORDER BY start_date ASC, cycle_number ASC`,
  );
  return rows.map(mapPlanningCycle);
}

export async function insertPlanningCycle(
  db: SQLiteDatabase,
  cycle: PlanningCycle,
): Promise<PlanningCycle> {
  const parsed = planningCycleSchema.parse(cycle);
  try {
    await db.runAsync(
      `INSERT INTO planning_cycles (
        id, program_id, source_program_version_id, cycle_number,
        start_date, end_date, duration_days, schedule_mode, schedule_snapshot_json,
        target_workouts_per_week, status, is_legacy, published_at, comment,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      parsed.id,
      parsed.programId,
      parsed.sourceProgramVersionId,
      parsed.cycleNumber,
      parsed.startDate,
      parsed.endDate,
      parsed.durationDays,
      parsed.scheduleMode,
      parsed.scheduleSnapshotJson,
      parsed.targetWorkoutsPerWeek,
      parsed.status,
      toDbFlag(parsed.isLegacy),
      parsed.publishedAt,
      parsed.comment,
      parsed.createdAt,
      parsed.updatedAt,
    );
  } catch (error) {
    rethrowConstraint(error, 'Такой номер тренировочного цикла уже существует.');
  }
  return parsed;
}

export async function updatePlanningCycle(
  db: SQLiteDatabase,
  cycle: PlanningCycle,
): Promise<PlanningCycle> {
  const parsed = planningCycleSchema.parse(cycle);
  const current = await getPlanningCycle(db, parsed.id);
  if (!current) {
    throw new Error('Тренировочный цикл не найден.');
  }
  if (current.programId !== parsed.programId) {
    throw new Error('Программу у цикла менять нельзя.');
  }
  if (current.cycleNumber !== parsed.cycleNumber) {
    throw new Error('Номер цикла менять нельзя.');
  }
  if (current.createdAt !== parsed.createdAt) {
    throw new Error('Дату создания цикла менять нельзя.');
  }

  await db.runAsync(
    `UPDATE planning_cycles SET
      source_program_version_id = ?, start_date = ?, end_date = ?, duration_days = ?,
      schedule_mode = ?, schedule_snapshot_json = ?, target_workouts_per_week = ?,
      status = ?, is_legacy = ?, published_at = ?, comment = ?, updated_at = ?
     WHERE id = ?`,
    parsed.sourceProgramVersionId,
    parsed.startDate,
    parsed.endDate,
    parsed.durationDays,
    parsed.scheduleMode,
    parsed.scheduleSnapshotJson,
    parsed.targetWorkoutsPerWeek,
    parsed.status,
    toDbFlag(parsed.isLegacy),
    parsed.publishedAt,
    parsed.comment,
    parsed.updatedAt,
    parsed.id,
  );
  return parsed;
}
