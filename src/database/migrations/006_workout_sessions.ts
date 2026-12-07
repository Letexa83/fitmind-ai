import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Миграция 6: ядро фактических тренировок + статусы PARTIALLY_COMPLETED / ABANDONED.
 * Каскадного удаления факта при удалении программы/слота нет (ON DELETE RESTRICT).
 */
export async function applyMigration006(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
PRAGMA foreign_keys = OFF;

CREATE TABLE scheduled_workouts_v6 (
  id TEXT PRIMARY KEY NOT NULL,
  program_id TEXT NOT NULL,
  planning_cycle_id TEXT NOT NULL,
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
  timezone TEXT NOT NULL DEFAULT 'local',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (program_id) REFERENCES programs (id) ON DELETE RESTRICT,
  FOREIGN KEY (planning_cycle_id) REFERENCES planning_cycles (id) ON DELETE RESTRICT,
  FOREIGN KEY (program_version_id) REFERENCES program_versions (id) ON DELETE RESTRICT,
  FOREIGN KEY (template_id) REFERENCES workout_templates (id) ON DELETE RESTRICT,
  CHECK (length(local_date) = 10),
  CHECK (length(original_local_date) = 10),
  CHECK (status IN (
    'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'PARTIALLY_COMPLETED', 'ABANDONED',
    'CANCELLED', 'MISSED', 'EXCLUDED_FROM_PLAN'
  )),
  CHECK (is_rescheduled IN (0, 1)),
  CHECK (origin IN ('generated', 'manual')),
  CHECK (sequence_index IS NULL OR sequence_index >= 0),
  CHECK (length(timezone) BETWEEN 1 AND 64)
);

INSERT INTO scheduled_workouts_v6 (
  id, program_id, planning_cycle_id, program_version_id, template_id, logical_template_id,
  local_date, original_local_date, status, is_rescheduled, origin, sequence_index,
  schedule_occurrence_key, timezone, created_at, updated_at
)
SELECT
  id, program_id, planning_cycle_id, program_version_id, template_id, logical_template_id,
  local_date, original_local_date, status, is_rescheduled, origin, sequence_index,
  schedule_occurrence_key, timezone, created_at, updated_at
FROM scheduled_workouts;

DROP TABLE scheduled_workouts;
ALTER TABLE scheduled_workouts_v6 RENAME TO scheduled_workouts;

CREATE INDEX IF NOT EXISTS idx_scheduled_local_date ON scheduled_workouts (local_date);
CREATE INDEX IF NOT EXISTS idx_scheduled_program_date ON scheduled_workouts (program_id, local_date);
CREATE INDEX IF NOT EXISTS idx_scheduled_status ON scheduled_workouts (status);
CREATE INDEX IF NOT EXISTS idx_scheduled_version ON scheduled_workouts (program_version_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_cycle ON scheduled_workouts (planning_cycle_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_scheduled_workouts_occurrence_key
  ON scheduled_workouts (schedule_occurrence_key);

CREATE TABLE workout_schedule_events_v6 (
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
    'STARTED', 'COMPLETED', 'PARTIALLY_COMPLETED', 'ABANDONED', 'DISCARDED_START',
    'MANUAL_RESULT_ENTERED',
    'PROGRAM_UNPUBLISHED', 'SCHEDULE_REGENERATED', 'EXCLUDED_FROM_PLAN',
    'PROGRAM_ARCHIVED', 'ADMINISTRATIVE_CORRECTION'
  )),
  CHECK (source IN ('user', 'system', 'ai')),
  CHECK (from_status IS NULL OR from_status IN (
    'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'PARTIALLY_COMPLETED', 'ABANDONED',
    'CANCELLED', 'MISSED', 'EXCLUDED_FROM_PLAN'
  )),
  CHECK (to_status IS NULL OR to_status IN (
    'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'PARTIALLY_COMPLETED', 'ABANDONED',
    'CANCELLED', 'MISSED', 'EXCLUDED_FROM_PLAN'
  )),
  CHECK (from_sequence_index IS NULL OR from_sequence_index >= 0),
  CHECK (to_sequence_index IS NULL OR to_sequence_index >= 0)
);

INSERT INTO workout_schedule_events_v6
SELECT * FROM workout_schedule_events;

DROP TABLE workout_schedule_events;
ALTER TABLE workout_schedule_events_v6 RENAME TO workout_schedule_events;

CREATE INDEX IF NOT EXISTS idx_schedule_events_workout
  ON workout_schedule_events (scheduled_workout_id, occurred_at);

CREATE TABLE workout_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  scheduled_workout_id TEXT,
  program_id TEXT,
  program_version_id TEXT,
  planning_cycle_id TEXT,
  workout_template_id TEXT,
  logical_template_id TEXT,
  title TEXT NOT NULL,
  source TEXT NOT NULL,
  status TEXT NOT NULL,
  plan_snapshot_json TEXT NOT NULL,
  local_date TEXT NOT NULL,
  timezone TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  duration_seconds INTEGER,
  pause_duration_seconds INTEGER,
  overall_difficulty INTEGER,
  comments TEXT,
  early_end_reason TEXT,
  sequence_advanced INTEGER NOT NULL DEFAULT 0,
  open_guard INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (scheduled_workout_id) REFERENCES scheduled_workouts (id) ON DELETE RESTRICT,
  FOREIGN KEY (program_id) REFERENCES programs (id) ON DELETE RESTRICT,
  FOREIGN KEY (program_version_id) REFERENCES program_versions (id) ON DELETE RESTRICT,
  FOREIGN KEY (planning_cycle_id) REFERENCES planning_cycles (id) ON DELETE RESTRICT,
  FOREIGN KEY (workout_template_id) REFERENCES workout_templates (id) ON DELETE RESTRICT,
  CHECK (source IN ('SCHEDULED', 'FREE', 'MANUAL')),
  CHECK (status IN (
    'IN_PROGRESS', 'PAUSED', 'COMPLETED', 'PARTIALLY_COMPLETED', 'ABANDONED', 'DISCARDED'
  )),
  CHECK (length(local_date) = 10),
  CHECK (length(timezone) BETWEEN 1 AND 64),
  CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  CHECK (pause_duration_seconds IS NULL OR pause_duration_seconds >= 0),
  CHECK (overall_difficulty IS NULL OR overall_difficulty BETWEEN 1 AND 10),
  CHECK (sequence_advanced IN (0, 1)),
  CHECK (
    (status IN ('IN_PROGRESS', 'PAUSED') AND open_guard = 1)
    OR (status NOT IN ('IN_PROGRESS', 'PAUSED') AND open_guard IS NULL)
  )
);

CREATE UNIQUE INDEX idx_workout_sessions_one_open
  ON workout_sessions (open_guard)
  WHERE open_guard = 1;

CREATE UNIQUE INDEX idx_workout_sessions_schedule_active
  ON workout_sessions (scheduled_workout_id)
  WHERE scheduled_workout_id IS NOT NULL AND status != 'DISCARDED';

CREATE INDEX idx_workout_sessions_status ON workout_sessions (status);
CREATE INDEX idx_workout_sessions_local_date ON workout_sessions (local_date);
CREATE INDEX idx_workout_sessions_started ON workout_sessions (started_at);

CREATE TABLE workout_items (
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
  FOREIGN KEY (replaces_item_id) REFERENCES workout_items (id) ON DELETE RESTRICT,
  CHECK (load_kind IN ('strength', 'swimming', 'bike')),
  CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'PARTIAL', 'SKIPPED', 'REPLACED')),
  CHECK (add_source IN ('FROM_PLAN', 'ADDED', 'REPLACEMENT')),
  CHECK (plan_sort_order >= 0),
  CHECK (actual_sort_order >= 0)
);

CREATE INDEX idx_workout_items_session ON workout_items (workout_session_id, actual_sort_order);
CREATE INDEX idx_workout_items_exercise ON workout_items (exercise_id);

CREATE TABLE strength_sets (
  id TEXT PRIMARY KEY NOT NULL,
  workout_item_id TEXT NOT NULL,
  set_index INTEGER NOT NULL,
  set_type TEXT NOT NULL,
  plan_weight_kg REAL,
  plan_min_reps INTEGER,
  plan_max_reps INTEGER,
  actual_weight_kg REAL,
  actual_reps INTEGER,
  weight_origin TEXT NOT NULL,
  reps_origin TEXT NOT NULL,
  weight_accounting_mode TEXT NOT NULL,
  implement_count INTEGER,
  side TEXT,
  rir INTEGER,
  rir_is_four_plus INTEGER NOT NULL DEFAULT 0,
  subjective_effort TEXT,
  status TEXT NOT NULL,
  equipment_id TEXT,
  equipment_snapshot_json TEXT,
  performed_at TEXT,
  comment TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (workout_item_id) REFERENCES workout_items (id) ON DELETE RESTRICT,
  FOREIGN KEY (equipment_id) REFERENCES equipment (id) ON DELETE RESTRICT,
  CHECK (set_index BETWEEN 1 AND 100),
  CHECK (set_type IN ('WARMUP', 'WORKING')),
  CHECK (weight_origin IN ('ABSENT', 'FROM_PLAN', 'FROM_PREVIOUS', 'USER_EDIT', 'CONFIRMED')),
  CHECK (reps_origin IN ('ABSENT', 'FROM_PLAN', 'FROM_PREVIOUS', 'USER_EDIT', 'CONFIRMED')),
  CHECK (weight_accounting_mode IN (
    'PER_DUMBBELL', 'PAIR_TOTAL', 'STACK', 'BARBELL_WITH_BAR',
    'ADDED_WEIGHT', 'BODYWEIGHT', 'COUNTERWEIGHT', 'UNSUPPORTED'
  )),
  CHECK (implement_count IS NULL OR implement_count BETWEEN 1 AND 4),
  CHECK (side IS NULL OR side IN ('LEFT', 'RIGHT', 'BOTH', 'NA')),
  CHECK (rir IS NULL OR rir BETWEEN 0 AND 3),
  CHECK (rir_is_four_plus IN (0, 1)),
  CHECK (subjective_effort IS NULL OR subjective_effort IN ('EASY', 'COMFORTABLE', 'HARD', 'LIMIT')),
  CHECK (status IN ('PLANNED', 'CONFIRMED', 'CANCELLED'))
);

CREATE UNIQUE INDEX idx_strength_sets_item_index ON strength_sets (workout_item_id, set_index);
CREATE INDEX idx_strength_sets_status ON strength_sets (status);

CREATE TABLE cardio_sessions (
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
  CHECK (load_kind IN ('swimming', 'bike')),
  CHECK (totals_source IN ('AGGREGATE', 'SEGMENTS')),
  CHECK (status IN ('PLANNED', 'CONFIRMED', 'CANCELLED'))
);

CREATE TABLE cardio_intervals (
  id TEXT PRIMARY KEY NOT NULL,
  cardio_session_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  title TEXT,
  distance_meters REAL,
  duration_seconds INTEGER,
  stroke TEXT,
  intensity INTEGER,
  fatigue INTEGER,
  comment TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (cardio_session_id) REFERENCES cardio_sessions (id) ON DELETE RESTRICT,
  CHECK (sort_order >= 0),
  CHECK (distance_meters IS NULL OR distance_meters >= 0),
  CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  CHECK (intensity IS NULL OR intensity BETWEEN 1 AND 10),
  CHECK (fatigue IS NULL OR fatigue BETWEEN 1 AND 5)
);

CREATE INDEX idx_cardio_intervals_session ON cardio_intervals (cardio_session_id, sort_order);

CREATE TABLE readiness_logs (
  id TEXT PRIMARY KEY NOT NULL,
  workout_session_id TEXT NOT NULL,
  phase TEXT NOT NULL,
  sleep_hours REAL,
  sleep_quality INTEGER,
  energy_level INTEGER,
  muscle_fatigue INTEGER,
  has_pain INTEGER,
  pain_location TEXT,
  overall_feeling INTEGER,
  comment TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (workout_session_id) REFERENCES workout_sessions (id) ON DELETE RESTRICT,
  CHECK (phase IN ('PRE', 'POST')),
  CHECK (sleep_hours IS NULL OR (sleep_hours >= 0 AND sleep_hours <= 24)),
  CHECK (sleep_quality IS NULL OR sleep_quality BETWEEN 1 AND 5),
  CHECK (energy_level IS NULL OR energy_level BETWEEN 1 AND 5),
  CHECK (muscle_fatigue IS NULL OR muscle_fatigue BETWEEN 1 AND 5),
  CHECK (has_pain IS NULL OR has_pain IN (0, 1)),
  CHECK (overall_feeling IS NULL OR overall_feeling BETWEEN 1 AND 10)
);

CREATE UNIQUE INDEX idx_readiness_session_phase ON readiness_logs (workout_session_id, phase);

CREATE TABLE workout_session_events (
  id TEXT PRIMARY KEY NOT NULL,
  workout_session_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  payload_json TEXT,
  comment TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (workout_session_id) REFERENCES workout_sessions (id) ON DELETE RESTRICT,
  CHECK (event_type IN (
    'STARTED', 'PAUSED', 'RESUMED', 'COMPLETED', 'PARTIALLY_COMPLETED', 'ABANDONED', 'DISCARDED',
    'ITEM_ADDED', 'ITEM_REPLACED', 'ITEM_SKIPPED', 'EQUIPMENT_CHANGED',
    'SET_CONFIRMED', 'SET_EDITED', 'CARDIO_SAVED', 'MANUAL_EDIT', 'SCHEDULE_LINKED',
    'REST_TIMER_STARTED', 'REST_TIMER_STOPPED'
  ))
);

CREATE INDEX idx_workout_session_events_session
  ON workout_session_events (workout_session_id, occurred_at);

CREATE TABLE rest_timers (
  id TEXT PRIMARY KEY NOT NULL,
  workout_session_id TEXT NOT NULL,
  strength_set_id TEXT,
  status TEXT NOT NULL,
  started_at TEXT,
  ends_at TEXT,
  remaining_ms_when_paused INTEGER,
  duration_ms INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (workout_session_id) REFERENCES workout_sessions (id) ON DELETE RESTRICT,
  FOREIGN KEY (strength_set_id) REFERENCES strength_sets (id) ON DELETE RESTRICT,
  CHECK (status IN ('RUNNING', 'PAUSED', 'COMPLETED', 'CANCELLED')),
  CHECK (duration_ms >= 0),
  CHECK (remaining_ms_when_paused IS NULL OR remaining_ms_when_paused >= 0)
);

CREATE UNIQUE INDEX idx_rest_timers_one_active_session
  ON rest_timers (workout_session_id)
  WHERE status IN ('RUNNING', 'PAUSED');

PRAGMA foreign_keys = ON;
`);
}
