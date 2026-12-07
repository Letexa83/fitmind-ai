import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Миграция 12: icon_key у упражнений + галереи фото + очередь очистки файлов.
 */
export async function applyMigration012(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
PRAGMA foreign_keys = ON;

ALTER TABLE exercises ADD COLUMN icon_key TEXT;

UPDATE exercises SET icon_key = CASE
  WHEN load_kind = 'swimming' THEN 'cardio_swim'
  WHEN load_kind = 'bike' THEN 'cardio_bike'
  WHEN load_kind = 'treadmill' THEN 'cardio_treadmill'
  WHEN category = 'dumbbells' THEN 'eq_dumbbell'
  WHEN category = 'barbell' THEN 'eq_barbell'
  WHEN category = 'machines' THEN 'eq_machine'
  WHEN category = 'cables' THEN 'eq_cable'
  WHEN category = 'bodyweight' THEN 'eq_bodyweight'
  ELSE 'misc_exercise'
END
WHERE icon_key IS NULL;

CREATE TABLE IF NOT EXISTS exercise_photos (
  id TEXT PRIMARY KEY NOT NULL,
  exercise_id TEXT NOT NULL,
  relative_path TEXT NOT NULL,
  caption TEXT,
  sort_order INTEGER NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (exercise_id) REFERENCES exercises (id) ON DELETE CASCADE,
  CHECK (length(relative_path) BETWEEN 1 AND 500),
  CHECK (caption IS NULL OR length(caption) <= 500),
  CHECK (sort_order >= 0),
  CHECK (is_primary IN (0, 1))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_exercise_photos_one_primary
  ON exercise_photos (exercise_id)
  WHERE is_primary = 1;

CREATE INDEX IF NOT EXISTS idx_exercise_photos_exercise_order
  ON exercise_photos (exercise_id, sort_order);

CREATE UNIQUE INDEX IF NOT EXISTS idx_exercise_photos_path
  ON exercise_photos (relative_path);

CREATE TABLE IF NOT EXISTS equipment_photos (
  id TEXT PRIMARY KEY NOT NULL,
  equipment_id TEXT NOT NULL,
  relative_path TEXT NOT NULL,
  caption TEXT,
  sort_order INTEGER NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (equipment_id) REFERENCES equipment (id) ON DELETE CASCADE,
  CHECK (length(relative_path) BETWEEN 1 AND 500),
  CHECK (caption IS NULL OR length(caption) <= 500),
  CHECK (sort_order >= 0),
  CHECK (is_primary IN (0, 1))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_equipment_photos_one_primary
  ON equipment_photos (equipment_id)
  WHERE is_primary = 1;

CREATE INDEX IF NOT EXISTS idx_equipment_photos_equipment_order
  ON equipment_photos (equipment_id, sort_order);

CREATE UNIQUE INDEX IF NOT EXISTS idx_equipment_photos_path
  ON equipment_photos (relative_path);

CREATE TABLE IF NOT EXISTS pending_photo_deletes (
  relative_path TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL
);
`);

  const integrity = await db.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
  if (!integrity || integrity.integrity_check !== 'ok') {
    throw new Error(
      `Миграция 012: integrity_check = ${integrity?.integrity_check ?? 'null'}.`,
    );
  }
}
