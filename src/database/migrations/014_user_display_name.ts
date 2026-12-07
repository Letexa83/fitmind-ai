import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Миграция 14: отображаемое имя пользователя в профиле (опционально).
 */
export async function applyMigration014(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
PRAGMA foreign_keys = ON;

ALTER TABLE user_profile ADD COLUMN display_name TEXT;
`);

  const integrity = await db.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
  if (!integrity || integrity.integrity_check !== 'ok') {
    throw new Error(
      `Миграция 014: integrity_check = ${integrity?.integrity_check ?? 'null'}.`,
    );
  }
}
