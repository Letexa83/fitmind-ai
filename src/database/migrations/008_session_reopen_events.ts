import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Миграция 8: события REOPENED для сессии и календарного слота.
 * Не меняет миграции 006/007. Фотографии переносятся на миграцию 009.
 */
export async function applyMigration008(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
PRAGMA foreign_keys = OFF;

CREATE TABLE workout_schedule_events_v8 (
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
    'REOPENED', 'MANUAL_RESULT_ENTERED',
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

INSERT INTO workout_schedule_events_v8
SELECT * FROM workout_schedule_events;

DROP TABLE workout_schedule_events;
ALTER TABLE workout_schedule_events_v8 RENAME TO workout_schedule_events;

CREATE INDEX IF NOT EXISTS idx_schedule_events_workout
  ON workout_schedule_events (scheduled_workout_id, occurred_at);

CREATE TABLE workout_session_events_v8 (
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
    'REOPENED',
    'ITEM_ADDED', 'ITEM_REPLACED', 'ITEM_SKIPPED', 'EQUIPMENT_CHANGED',
    'SET_CONFIRMED', 'SET_EDITED', 'CARDIO_SAVED', 'MANUAL_EDIT', 'SCHEDULE_LINKED',
    'REST_TIMER_STARTED', 'REST_TIMER_STOPPED'
  ))
);

INSERT INTO workout_session_events_v8
SELECT * FROM workout_session_events;

DROP TABLE workout_session_events;
ALTER TABLE workout_session_events_v8 RENAME TO workout_session_events;

CREATE INDEX IF NOT EXISTS idx_workout_session_events_session
  ON workout_session_events (workout_session_id, occurred_at);

PRAGMA foreign_keys = ON;
`);
}
