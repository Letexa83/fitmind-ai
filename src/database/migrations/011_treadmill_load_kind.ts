import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Миграция 11: load_kind / category treadmill.
 * Пересобирает CHECK на exercises, workout_template_items,
 * workout_items и cardio_sessions без потери данных.
 * Фотографии сдвинуты на миграцию 012.
 */
export async function applyMigration011(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
PRAGMA foreign_keys = OFF;

CREATE TABLE exercises_v11 (
  id TEXT PRIMARY KEY NOT NULL,
  catalog_key TEXT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  load_kind TEXT NOT NULL,
  technique_description TEXT,
  technique_notes TEXT,
  recommended_rest_seconds INTEGER,
  dumbbell_weight_mode TEXT,
  is_favorite INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0,
  is_system INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (length(name) BETWEEN 1 AND 200),
  CHECK (category IN (
    'machines', 'dumbbells', 'barbell', 'bodyweight', 'cables',
    'swimming', 'bike', 'treadmill', 'other_cardio'
  )),
  CHECK (load_kind IN ('strength', 'swimming', 'bike', 'treadmill')),
  CHECK (
    recommended_rest_seconds IS NULL
    OR recommended_rest_seconds BETWEEN 0 AND 3600
  ),
  CHECK (
    dumbbell_weight_mode IS NULL
    OR dumbbell_weight_mode IN ('per_dumbbell', 'pair_total')
  ),
  CHECK (is_favorite IN (0, 1)),
  CHECK (is_archived IN (0, 1)),
  CHECK (is_system IN (0, 1))
);

INSERT INTO exercises_v11 (
  id, catalog_key, name, category, load_kind, technique_description, technique_notes,
  recommended_rest_seconds, dumbbell_weight_mode, is_favorite, is_archived, is_system,
  created_at, updated_at
)
SELECT
  id, catalog_key, name, category, load_kind, technique_description, technique_notes,
  recommended_rest_seconds, dumbbell_weight_mode, is_favorite, is_archived, is_system,
  created_at, updated_at
FROM exercises;

DROP TABLE exercises;
ALTER TABLE exercises_v11 RENAME TO exercises;

CREATE UNIQUE INDEX IF NOT EXISTS idx_exercises_catalog_key
  ON exercises (catalog_key)
  WHERE catalog_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_exercises_name ON exercises (name);
CREATE INDEX IF NOT EXISTS idx_exercises_category ON exercises (category);
CREATE INDEX IF NOT EXISTS idx_exercises_archived ON exercises (is_archived);
CREATE INDEX IF NOT EXISTS idx_exercises_load_kind ON exercises (load_kind);

CREATE TABLE workout_template_items_v11 (
  id TEXT PRIMARY KEY NOT NULL,
  template_id TEXT NOT NULL,
  program_version_id TEXT NOT NULL,
  logical_item_id TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  equipment_id TEXT,
  sort_order INTEGER NOT NULL,
  load_kind TEXT NOT NULL,
  params_json TEXT NOT NULL,
  exercise_name_snapshot TEXT NOT NULL,
  exercise_category_snapshot TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (program_version_id, logical_item_id),
  FOREIGN KEY (template_id) REFERENCES workout_templates (id) ON DELETE CASCADE,
  FOREIGN KEY (program_version_id) REFERENCES program_versions (id) ON DELETE CASCADE,
  FOREIGN KEY (exercise_id) REFERENCES exercises (id) ON DELETE RESTRICT,
  FOREIGN KEY (equipment_id) REFERENCES equipment (id) ON DELETE RESTRICT,
  CHECK (sort_order >= 0),
  CHECK (load_kind IN ('strength', 'swimming', 'bike', 'treadmill')),
  CHECK (json_valid(params_json)),
  CHECK (length(exercise_name_snapshot) BETWEEN 1 AND 200),
  CHECK (exercise_category_snapshot IN (
    'machines', 'dumbbells', 'barbell', 'bodyweight', 'cables',
    'swimming', 'bike', 'treadmill', 'other_cardio'
  ))
);

INSERT INTO workout_template_items_v11 (
  id, template_id, program_version_id, logical_item_id, exercise_id, equipment_id,
  sort_order, load_kind, params_json, exercise_name_snapshot, exercise_category_snapshot,
  created_at, updated_at
)
SELECT
  id, template_id, program_version_id, logical_item_id, exercise_id, equipment_id,
  sort_order, load_kind, params_json, exercise_name_snapshot, exercise_category_snapshot,
  created_at, updated_at
FROM workout_template_items;

DROP TABLE workout_template_items;
ALTER TABLE workout_template_items_v11 RENAME TO workout_template_items;

CREATE INDEX IF NOT EXISTS idx_template_items_template
  ON workout_template_items (template_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_template_items_exercise
  ON workout_template_items (exercise_id);
CREATE INDEX IF NOT EXISTS idx_template_items_equipment
  ON workout_template_items (equipment_id);

CREATE TABLE workout_items_v11 (
  id TEXT PRIMARY KEY NOT NULL,
  workout_session_id TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  equipment_id TEXT,
  source_template_item_id TEXT,
  logical_item_id TEXT NOT NULL,
  exercise_name_snapshot TEXT NOT NULL,
  load_kind TEXT NOT NULL,
  muscle_groups_json TEXT,
  equipment_snapshot_json TEXT,
  plan_params_json TEXT NOT NULL,
  actual_params_json TEXT,
  plan_sort_order INTEGER NOT NULL,
  actual_sort_order INTEGER NOT NULL,
  status TEXT NOT NULL,
  add_source TEXT NOT NULL,
  skip_or_replace_reason TEXT,
  comment TEXT,
  replaces_item_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (workout_session_id) REFERENCES workout_sessions (id) ON DELETE RESTRICT,
  FOREIGN KEY (exercise_id) REFERENCES exercises (id) ON DELETE RESTRICT,
  FOREIGN KEY (equipment_id) REFERENCES equipment (id) ON DELETE RESTRICT,
  FOREIGN KEY (replaces_item_id) REFERENCES workout_items_v11 (id) ON DELETE RESTRICT,
  CHECK (load_kind IN ('strength', 'swimming', 'bike', 'treadmill')),
  CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'PARTIAL', 'SKIPPED', 'REPLACED')),
  CHECK (add_source IN ('FROM_PLAN', 'ADDED', 'REPLACEMENT')),
  CHECK (plan_sort_order >= 0),
  CHECK (actual_sort_order >= 0)
);

INSERT INTO workout_items_v11 (
  id, workout_session_id, exercise_id, equipment_id, source_template_item_id, logical_item_id,
  exercise_name_snapshot, load_kind, muscle_groups_json, equipment_snapshot_json,
  plan_params_json, actual_params_json, plan_sort_order, actual_sort_order, status, add_source,
  skip_or_replace_reason, comment, replaces_item_id, created_at, updated_at
)
SELECT
  id, workout_session_id, exercise_id, equipment_id, source_template_item_id, logical_item_id,
  exercise_name_snapshot, load_kind, muscle_groups_json, equipment_snapshot_json,
  plan_params_json, actual_params_json, plan_sort_order, actual_sort_order, status, add_source,
  skip_or_replace_reason, comment, replaces_item_id, created_at, updated_at
FROM workout_items;

DROP TABLE workout_items;
ALTER TABLE workout_items_v11 RENAME TO workout_items;

CREATE INDEX IF NOT EXISTS idx_workout_items_session
  ON workout_items (workout_session_id, actual_sort_order);
CREATE INDEX IF NOT EXISTS idx_workout_items_exercise
  ON workout_items (exercise_id);

CREATE TABLE cardio_sessions_v11 (
  id TEXT PRIMARY KEY NOT NULL,
  workout_item_id TEXT NOT NULL UNIQUE,
  load_kind TEXT NOT NULL,
  plan_params_json TEXT,
  actual_params_json TEXT NOT NULL,
  totals_source TEXT NOT NULL DEFAULT 'AGGREGATE',
  status TEXT NOT NULL,
  performed_at TEXT,
  comment TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (workout_item_id) REFERENCES workout_items (id) ON DELETE RESTRICT,
  CHECK (load_kind IN ('swimming', 'bike', 'treadmill')),
  CHECK (totals_source IN ('AGGREGATE', 'SEGMENTS')),
  CHECK (status IN ('PLANNED', 'CONFIRMED', 'CANCELLED'))
);

INSERT INTO cardio_sessions_v11 (
  id, workout_item_id, load_kind, plan_params_json, actual_params_json,
  totals_source, status, performed_at, comment, created_at, updated_at
)
SELECT
  id, workout_item_id, load_kind, plan_params_json, actual_params_json,
  totals_source, status, performed_at, comment, created_at, updated_at
FROM cardio_sessions;

DROP TABLE cardio_sessions;
ALTER TABLE cardio_sessions_v11 RENAME TO cardio_sessions;

PRAGMA foreign_keys = ON;
`);

  const fkRows = await db.getAllAsync<{ table: string; rowid: number }>('PRAGMA foreign_key_check');
  if (fkRows.length > 0) {
    throw new Error(
      `Миграция 011: нарушены внешние ключи (${fkRows.length}). Откатите базу или обратитесь к разработчику.`,
    );
  }

  const integrity = await db.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
  if (!integrity || integrity.integrity_check !== 'ok') {
    throw new Error(
      `Миграция 011: integrity_check = ${integrity?.integrity_check ?? 'null'}.`,
    );
  }
}
