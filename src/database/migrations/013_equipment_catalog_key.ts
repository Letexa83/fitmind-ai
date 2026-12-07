import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Миграция 13: catalog_key у оборудования для идемпотентного импорта каталога 4.4.1.
 */
export async function applyMigration013(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
PRAGMA foreign_keys = ON;

ALTER TABLE equipment ADD COLUMN catalog_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_equipment_catalog_key
  ON equipment (catalog_key)
  WHERE catalog_key IS NOT NULL;
`);

  const integrity = await db.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
  if (!integrity || integrity.integrity_check !== 'ok') {
    throw new Error(
      `Миграция 013: integrity_check = ${integrity?.integrity_check ?? 'null'}.`,
    );
  }
}
