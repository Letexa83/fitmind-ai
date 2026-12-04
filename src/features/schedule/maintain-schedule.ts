import type { SQLiteDatabase } from 'expo-sqlite';

import { ensureFixedHorizon } from '@/features/schedule/ensure-fixed-horizon';
import { markMissedWorkouts } from '@/features/schedule/mark-missed';
import { toLocalDateString } from '@/utils/datetime';

let tail: Promise<void> = Promise.resolve();

/** Пропуски и горизонт фиксированного графика. Повторные вызовы ждут друг друга. */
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
  await ensureFixedHorizon(db, { today });
}
