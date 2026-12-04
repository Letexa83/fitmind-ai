import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Версия 2: справочник упражнений, тренажёры, программы,
 * шаблоны дней и календарь запланированных тренировок.
 * Уже применённую миграцию 001 не изменяет.
 */
export const MIGRATION_002_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS exercises (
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
    'swimming', 'bike', 'other_cardio'
  )),
  CHECK (load_kind IN ('strength', 'swimming', 'bike')),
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

CREATE TABLE IF NOT EXISTS exercise_muscles (
  exercise_id TEXT NOT NULL,
  muscle_group TEXT NOT NULL,
  role TEXT NOT NULL,
  PRIMARY KEY (exercise_id, muscle_group),
  FOREIGN KEY (exercise_id) REFERENCES exercises (id) ON DELETE CASCADE,
  CHECK (role IN ('primary', 'secondary')),
  CHECK (muscle_group IN (
    'chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'abs',
    'glutes', 'quads', 'hamstrings', 'calves', 'endurance'
  ))
);

CREATE TABLE IF NOT EXISTS equipment (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  manufacturer TEXT,
  model TEXT,
  gym_name TEXT,
  location_label TEXT,
  seat_position TEXT,
  backrest_position TEXT,
  handle_settings TEXT,
  weight_min_kg REAL,
  weight_max_kg REAL,
  weight_step_kg REAL,
  available_weights_json TEXT NOT NULL DEFAULT '[]',
  comments TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (length(name) BETWEEN 1 AND 200),
  CHECK (is_archived IN (0, 1)),
  CHECK (json_valid(available_weights_json))
);

CREATE TABLE IF NOT EXISTS exercise_equipment (
  exercise_id TEXT NOT NULL,
  equipment_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (exercise_id, equipment_id),
  FOREIGN KEY (exercise_id) REFERENCES exercises (id) ON DELETE CASCADE,
  FOREIGN KEY (equipment_id) REFERENCES equipment (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS programs (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  goal TEXT,
  start_date TEXT,
  cycle_length_weeks INTEGER,
  schedule_mode TEXT NOT NULL,
  target_workouts_per_week INTEGER NOT NULL,
  sequence_position INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (length(name) BETWEEN 1 AND 200),
  CHECK (schedule_mode IN ('fixed_weekly', 'floating')),
  CHECK (target_workouts_per_week BETWEEN 1 AND 14),
  CHECK (sequence_position >= 0),
  CHECK (cycle_length_weeks IS NULL OR cycle_length_weeks BETWEEN 1 AND 104),
  CHECK (start_date IS NULL OR length(start_date) = 10),
  CHECK (is_active IN (0, 1)),
  CHECK (is_archived IN (0, 1))
);

CREATE TABLE IF NOT EXISTS program_versions (
  id TEXT PRIMARY KEY NOT NULL,
  program_id TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  status TEXT NOT NULL,
  source TEXT NOT NULL,
  comment TEXT,
  change_reason TEXT,
  created_at TEXT NOT NULL,
  published_at TEXT,
  UNIQUE (program_id, version_number),
  FOREIGN KEY (program_id) REFERENCES programs (id) ON DELETE CASCADE,
  CHECK (version_number >= 1),
  CHECK (status IN ('draft', 'published')),
  CHECK (source IN ('manual', 'ai'))
);

CREATE TABLE IF NOT EXISTS workout_templates (
  id TEXT PRIMARY KEY NOT NULL,
  program_version_id TEXT NOT NULL,
  logical_template_id TEXT NOT NULL,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  weekdays_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (program_version_id, logical_template_id),
  FOREIGN KEY (program_version_id) REFERENCES program_versions (id) ON DELETE CASCADE,
  CHECK (length(name) BETWEEN 1 AND 200),
  CHECK (sort_order >= 0),
  CHECK (json_valid(weekdays_json))
);

CREATE TABLE IF NOT EXISTS workout_template_items (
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
  CHECK (load_kind IN ('strength', 'swimming', 'bike')),
  CHECK (json_valid(params_json)),
  CHECK (length(exercise_name_snapshot) BETWEEN 1 AND 200),
  CHECK (exercise_category_snapshot IN (
    'machines', 'dumbbells', 'barbell', 'bodyweight', 'cables',
    'swimming', 'bike', 'other_cardio'
  ))
);

CREATE TABLE IF NOT EXISTS scheduled_workouts (
  id TEXT PRIMARY KEY NOT NULL,
  program_id TEXT NOT NULL,
  program_version_id TEXT NOT NULL,
  template_id TEXT NOT NULL,
  logical_template_id TEXT NOT NULL,
  local_date TEXT NOT NULL,
  original_local_date TEXT NOT NULL,
  status TEXT NOT NULL,
  is_rescheduled INTEGER NOT NULL DEFAULT 0,
  origin TEXT NOT NULL,
  sequence_index INTEGER,
  schedule_occurrence_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (program_id) REFERENCES programs (id) ON DELETE RESTRICT,
  FOREIGN KEY (program_version_id) REFERENCES program_versions (id) ON DELETE RESTRICT,
  FOREIGN KEY (template_id) REFERENCES workout_templates (id) ON DELETE RESTRICT,
  CHECK (length(local_date) = 10),
  CHECK (length(original_local_date) = 10),
  CHECK (status IN ('PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'MISSED')),
  CHECK (is_rescheduled IN (0, 1)),
  CHECK (origin IN ('generated', 'manual')),
  CHECK (sequence_index IS NULL OR sequence_index >= 0)
);

CREATE TABLE IF NOT EXISTS workout_schedule_events (
  id TEXT PRIMARY KEY NOT NULL,
  scheduled_workout_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  source TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  from_local_date TEXT,
  to_local_date TEXT,
  from_status TEXT,
  to_status TEXT,
  from_logical_template_id TEXT,
  to_logical_template_id TEXT,
  from_program_version_id TEXT,
  to_program_version_id TEXT,
  from_sequence_index INTEGER,
  to_sequence_index INTEGER,
  comment TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (scheduled_workout_id) REFERENCES scheduled_workouts (id) ON DELETE RESTRICT,
  CHECK (event_type IN (
    'CREATED', 'RESCHEDULED', 'CANCELLED', 'RESTORED', 'MARKED_MISSED',
    'REASON_UPDATED', 'SWAPPED', 'SEQUENCE_ADVANCED', 'PROGRAM_VERSION_UPDATED',
    'STARTED', 'COMPLETED'
  )),
  CHECK (source IN ('user', 'system', 'ai')),
  CHECK (from_status IS NULL OR from_status IN (
    'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'MISSED'
  )),
  CHECK (to_status IS NULL OR to_status IN (
    'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'MISSED'
  )),
  CHECK (from_sequence_index IS NULL OR from_sequence_index >= 0),
  CHECK (to_sequence_index IS NULL OR to_sequence_index >= 0)
);

CREATE TABLE IF NOT EXISTS schedule_change_reasons (
  id TEXT PRIMARY KEY NOT NULL,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  is_system INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (length(code) BETWEEN 1 AND 64),
  CHECK (length(name) BETWEEN 1 AND 200),
  CHECK (category IN (
    'organizational', 'physical_recovery', 'motivation_emotion',
    'planned_change', 'other', 'unknown'
  )),
  CHECK (is_system IN (0, 1)),
  CHECK (is_archived IN (0, 1)),
  CHECK (sort_order >= 0)
);

CREATE TABLE IF NOT EXISTS workout_schedule_event_reasons (
  id TEXT PRIMARY KEY NOT NULL,
  event_id TEXT NOT NULL,
  reason_id TEXT NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 0,
  code_snapshot TEXT NOT NULL,
  name_snapshot TEXT NOT NULL,
  category_snapshot TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (event_id) REFERENCES workout_schedule_events (id) ON DELETE CASCADE,
  FOREIGN KEY (reason_id) REFERENCES schedule_change_reasons (id) ON DELETE RESTRICT,
  CHECK (is_primary IN (0, 1)),
  CHECK (length(code_snapshot) BETWEEN 1 AND 64),
  CHECK (length(name_snapshot) BETWEEN 1 AND 200),
  CHECK (category_snapshot IN (
    'organizational', 'physical_recovery', 'motivation_emotion',
    'planned_change', 'other', 'unknown'
  ))
);

CREATE TABLE IF NOT EXISTS app_data_flags (
  flag_key TEXT PRIMARY KEY NOT NULL,
  flag_value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_exercises_catalog_key
  ON exercises (catalog_key)
  WHERE catalog_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_exercises_name
  ON exercises (name);
CREATE INDEX IF NOT EXISTS idx_exercises_category
  ON exercises (category);
CREATE INDEX IF NOT EXISTS idx_exercises_archived
  ON exercises (is_archived);
CREATE INDEX IF NOT EXISTS idx_exercises_load_kind
  ON exercises (load_kind);

CREATE INDEX IF NOT EXISTS idx_exercise_muscles_group
  ON exercise_muscles (muscle_group);
CREATE UNIQUE INDEX IF NOT EXISTS idx_exercise_muscles_one_primary
  ON exercise_muscles (exercise_id)
  WHERE role = 'primary';

CREATE INDEX IF NOT EXISTS idx_equipment_name
  ON equipment (name);
CREATE INDEX IF NOT EXISTS idx_equipment_archived
  ON equipment (is_archived);
CREATE INDEX IF NOT EXISTS idx_exercise_equipment_equipment
  ON exercise_equipment (equipment_id);

CREATE INDEX IF NOT EXISTS idx_programs_archived
  ON programs (is_archived);
CREATE UNIQUE INDEX IF NOT EXISTS idx_programs_one_active
  ON programs (is_active)
  WHERE is_active = 1;

CREATE INDEX IF NOT EXISTS idx_program_versions_program
  ON program_versions (program_id, version_number);
CREATE UNIQUE INDEX IF NOT EXISTS idx_program_versions_one_draft
  ON program_versions (program_id)
  WHERE status = 'draft';

CREATE INDEX IF NOT EXISTS idx_workout_templates_version
  ON workout_templates (program_version_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_template_items_template
  ON workout_template_items (template_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_template_items_exercise
  ON workout_template_items (exercise_id);
CREATE INDEX IF NOT EXISTS idx_template_items_equipment
  ON workout_template_items (equipment_id);

CREATE INDEX IF NOT EXISTS idx_scheduled_local_date
  ON scheduled_workouts (local_date);
CREATE INDEX IF NOT EXISTS idx_scheduled_program_date
  ON scheduled_workouts (program_id, local_date);
CREATE INDEX IF NOT EXISTS idx_scheduled_status
  ON scheduled_workouts (status);
CREATE INDEX IF NOT EXISTS idx_scheduled_version
  ON scheduled_workouts (program_version_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_scheduled_workouts_occurrence_key
  ON scheduled_workouts (schedule_occurrence_key);

CREATE INDEX IF NOT EXISTS idx_schedule_events_workout
  ON workout_schedule_events (scheduled_workout_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_event_reasons_event
  ON workout_schedule_event_reasons (event_id);
CREATE INDEX IF NOT EXISTS idx_event_reasons_reason
  ON workout_schedule_event_reasons (reason_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_event_reasons_one_primary
  ON workout_schedule_event_reasons (event_id)
  WHERE is_primary = 1;
`;

export async function applyMigration002(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(MIGRATION_002_SQL);
}
