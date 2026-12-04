import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Длительность программы в днях для планирования календаря.
 * Существующие программы с длиной цикла в неделях получают duration_days = weeks * 7.
 */
export async function applyMigration004(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
ALTER TABLE programs ADD COLUMN duration_days INTEGER;

UPDATE programs
SET duration_days = cycle_length_weeks * 7
WHERE cycle_length_weeks IS NOT NULL
  AND duration_days IS NULL;
`);
}
