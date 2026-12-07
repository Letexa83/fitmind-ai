import type { SQLiteDatabase } from 'expo-sqlite';

import { listPlanningCyclesByProgram } from '@/database/repositories/planning-cycles-repository';
import { getActiveProgram } from '@/database/repositories/programs-repository';
import { maintainPlanningCycles } from '@/features/planning/plan-cycle';
import { ensureFixedHorizon } from '@/features/schedule/ensure-fixed-horizon';
import { markMissedWorkouts } from '@/features/schedule/mark-missed';
import { toLocalDateString } from '@/utils/datetime';

let tail: Promise<void> = Promise.resolve();

/**
 * Пропуски, статусы циклов, дозаполнение уже опубликованных открытых циклов.
 * Новый цикл НЕ создаёт.
 */
export function runScheduleMaintenance(
  db: SQLiteDatabase,
  today = toLocalDateString(),
): Promise<void> {
  const run = tail.then(() => applyScheduleMaintenance(db, today));
  tail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function applyScheduleMaintenance(db: SQLiteDatabase, today: string): Promise<void> {
  await markMissedWorkouts(db, { today });
  await maintainPlanningCycles(db, today);

  const program = await getActiveProgram(db);
  if (!program || program.scheduleMode !== 'fixed_weekly' || program.isArchived) {
    return;
  }

  const cycles = await listPlanningCyclesByProgram(db, program.id);
  for (const cycle of cycles) {
    if (cycle.status !== 'CURRENT' && cycle.status !== 'PLANNED') {
      continue;
    }
    if (cycle.endDate !== null && cycle.endDate < today) {
      continue;
    }
    await ensureFixedHorizon(db, { today, cycleId: cycle.id });
  }
}
