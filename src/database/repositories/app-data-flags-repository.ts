import type { SQLiteDatabase } from 'expo-sqlite';

type FlagRow = {
  flag_value: string;
};

export async function getAppDataFlag(
  db: SQLiteDatabase,
  flagKey: string,
): Promise<string | null> {
  const row = await db.getFirstAsync<FlagRow>(
    'SELECT flag_value FROM app_data_flags WHERE flag_key = ? LIMIT 1',
    flagKey,
  );
  return row?.flag_value ?? null;
}

export async function setAppDataFlag(
  db: SQLiteDatabase,
  flagKey: string,
  flagValue: string,
  updatedAt: string,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO app_data_flags (flag_key, flag_value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(flag_key) DO UPDATE SET
       flag_value = excluded.flag_value,
       updated_at = excluded.updated_at`,
    flagKey,
    flagValue,
    updatedAt,
  );
}
