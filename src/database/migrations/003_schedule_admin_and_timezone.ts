import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Миграция 3: административные статусы календаря, расширенные типы событий,
 * timezone у запланированных тренировок.
 * Не изменяет миграцию 2 — пересоздаёт таблицы с новыми CHECK.
 */
export async function applyMigration003(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
PRAGMA foreign_keys = OFF;

CREATE TABLE scheduled_workouts_v3 (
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
  timezone TEXT NOT NULL DEFAULT 'local',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (program_id) REFERENCES programs (id) ON DELETE RESTRICT,
  FOREIGN KEY (program_version_id) REFERENCES program_versions (id) ON DELETE RESTRICT,
  FOREIGN KEY (template_id) REFERENCES workout_templates (id) ON DELETE RESTRICT,
  CHECK (length(local_date) = 10),
  CHECK (length(original_local_date) = 10),
  CHECK (status IN (
    'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'MISSED', 'EXCLUDED_FROM_PLAN'
  )),
  CHECK (is_rescheduled IN (0, 1)),
  CHECK (origin IN ('generated', 'manual')),
  CHECK (sequence_index IS NULL OR sequence_index >= 0),
  CHECK (length(timezone) BETWEEN 1 AND 64)
);

INSERT INTO scheduled_workouts_v3 (
  id, program_id, program_version_id, template_id, logical_template_id,
  local_date, original_local_date, status, is_rescheduled, origin, sequence_index,
  schedule_occurrence_key, timezone, created_at, updated_at
)
SELECT
  id, program_id, program_version_id, template_id, logical_template_id,
  local_date, original_local_date, status, is_rescheduled, origin, sequence_index,
  schedule_occurrence_key, 'local', created_at, updated_at
FROM scheduled_workouts;

DROP TABLE scheduled_workouts;
ALTER TABLE scheduled_workouts_v3 RENAME TO scheduled_workouts;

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

CREATE TABLE workout_schedule_events_v3 (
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
    'STARTED', 'COMPLETED',
    'PROGRAM_UNPUBLISHED', 'SCHEDULE_REGENERATED', 'EXCLUDED_FROM_PLAN',
    'PROGRAM_ARCHIVED', 'ADMINISTRATIVE_CORRECTION'
  )),
  CHECK (source IN ('user', 'system', 'ai')),
  CHECK (from_status IS NULL OR from_status IN (
    'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'MISSED', 'EXCLUDED_FROM_PLAN'
  )),
  CHECK (to_status IS NULL OR to_status IN (
    'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'MISSED', 'EXCLUDED_FROM_PLAN'
  )),
  CHECK (from_sequence_index IS NULL OR from_sequence_index >= 0),
  CHECK (to_sequence_index IS NULL OR to_sequence_index >= 0)
);

INSERT INTO workout_schedule_events_v3 (
  id, scheduled_workout_id, event_type, source, occurred_at,
  from_local_date, to_local_date, from_status, to_status,
  from_logical_template_id, to_logical_template_id,
  from_program_version_id, to_program_version_id,
  from_sequence_index, to_sequence_index, comment, created_at
)
SELECT
  id, scheduled_workout_id, event_type, source, occurred_at,
  from_local_date, to_local_date, from_status, to_status,
  from_logical_template_id, to_logical_template_id,
  from_program_version_id, to_program_version_id,
  from_sequence_index, to_sequence_index, comment, created_at
FROM workout_schedule_events;

DROP TABLE workout_schedule_events;
ALTER TABLE workout_schedule_events_v3 RENAME TO workout_schedule_events;

CREATE INDEX IF NOT EXISTS idx_schedule_events_workout
  ON workout_schedule_events (scheduled_workout_id);

PRAGMA foreign_keys = ON;
`);
}
