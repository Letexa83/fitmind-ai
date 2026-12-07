import type { SQLiteDatabase } from 'expo-sqlite';

import {
  findActiveSessionByScheduledWorkoutId,
  findOpenWorkoutSession,
} from '@/database/repositories/workout-sessions-repository';
import type { ScheduleStatus } from '@/domain/schedule/constants';

const BLOCKED_MUTATION_STATUSES: readonly ScheduleStatus[] = [
  'IN_PROGRESS',
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'ABANDONED',
];

export function scheduleStatusBlocksMutation(status: ScheduleStatus): boolean {
  return (BLOCKED_MUTATION_STATUSES as readonly string[]).includes(status);
}

export async function assertNoOpenWorkoutSession(
  db: SQLiteDatabase,
  message = 'Сначала завершите или продолжите незавершённую тренировку.',
): Promise<void> {
  const open = await findOpenWorkoutSession(db);
  if (open) {
    throw new Error(message);
  }
}

export async function assertScheduledWorkoutMutable(
  db: SQLiteDatabase,
  scheduledWorkoutId: string,
  actionLabel: string,
): Promise<void> {
  const session = await findActiveSessionByScheduledWorkoutId(db, scheduledWorkoutId);
  if (!session) {
    return;
  }
  if (session.status === 'DISCARDED') {
    return;
  }
  throw new Error(
    `Нельзя выполнить «${actionLabel}»: календарное событие связано с фактической тренировкой (${session.status}).`,
  );
}

export async function countSessionsForCycle(
  db: SQLiteDatabase,
  planningCycleId: string,
): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM workout_sessions
     WHERE planning_cycle_id = ? AND status != 'DISCARDED'`,
    planningCycleId,
  );
  return row?.count ?? 0;
}

export async function assertCycleHasNoFactHistory(
  db: SQLiteDatabase,
  planningCycleId: string,
  actionLabel: string,
): Promise<void> {
  const count = await countSessionsForCycle(db, planningCycleId);
  if (count > 0) {
    throw new Error(
      `Нельзя выполнить «${actionLabel}»: у цикла есть фактические тренировки (${count}).`,
    );
  }
}

export async function countSessionsForProgram(
  db: SQLiteDatabase,
  programId: string,
): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM workout_sessions
     WHERE program_id = ? AND status != 'DISCARDED'`,
    programId,
  );
  return row?.count ?? 0;
}

export async function assertProgramHasNoFactHistory(
  db: SQLiteDatabase,
  programId: string,
  actionLabel: string,
): Promise<void> {
  const count = await countSessionsForProgram(db, programId);
  if (count > 0) {
    throw new Error(
      `Нельзя выполнить «${actionLabel}»: у программы есть фактические тренировки (${count}).`,
    );
  }
}

/**
 * Полное удаление сессий (включая DISCARDED) по условию WHERE.
 * Нужно перед удалением цикла/программы: FK на session/cycle/program — RESTRICT.
 */
export async function purgeWorkoutSessionsWhere(
  db: SQLiteDatabase,
  whereSql: string,
  ...params: (string | number)[]
): Promise<number> {
  const countRow = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM workout_sessions WHERE ${whereSql}`,
    ...params,
  );
  const count = countRow?.count ?? 0;
  if (count === 0) {
    return 0;
  }

  const sessionIds = `SELECT id FROM workout_sessions WHERE ${whereSql}`;
  const itemIds = `SELECT id FROM workout_items WHERE workout_session_id IN (${sessionIds})`;
  const cardioIds = `SELECT id FROM cardio_sessions WHERE workout_item_id IN (${itemIds})`;

  await db.runAsync(
    `DELETE FROM rest_timers WHERE workout_session_id IN (${sessionIds})`,
    ...params,
  );
  await db.runAsync(
    `DELETE FROM cardio_intervals WHERE cardio_session_id IN (${cardioIds})`,
    ...params,
  );
  await db.runAsync(
    `DELETE FROM cardio_sessions WHERE workout_item_id IN (${itemIds})`,
    ...params,
  );
  await db.runAsync(
    `DELETE FROM strength_sets WHERE workout_item_id IN (${itemIds})`,
    ...params,
  );
  await db.runAsync(
    `DELETE FROM workout_items WHERE workout_session_id IN (${sessionIds})`,
    ...params,
  );
  await db.runAsync(
    `DELETE FROM workout_session_events WHERE workout_session_id IN (${sessionIds})`,
    ...params,
  );
  await db.runAsync(
    `DELETE FROM readiness_logs WHERE workout_session_id IN (${sessionIds})`,
    ...params,
  );
  await db.runAsync(`DELETE FROM workout_sessions WHERE ${whereSql}`, ...params);
  return count;
}
