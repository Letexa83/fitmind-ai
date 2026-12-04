import type { SQLiteDatabase } from 'expo-sqlite';

/** Первая схема: профиль, настройки и измерения. */
export async function applyMigration001(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS user_profile (
      id TEXT PRIMARY KEY NOT NULL,
      age INTEGER NOT NULL,
      height_cm REAL NOT NULL,
      current_weight_kg REAL NOT NULL,
      target_weight_kg REAL,
      sex TEXT NOT NULL,
      experience_level TEXT NOT NULL,
      workouts_per_week INTEGER NOT NULL,
      preferred_duration_minutes INTEGER NOT NULL,
      preferred_load_types TEXT NOT NULL,
      goals TEXT NOT NULL,
      priority_muscle_groups TEXT NOT NULL,
      excluded_muscle_groups TEXT NOT NULL,
      unwanted_exercises TEXT NOT NULL,
      load_restrictions TEXT NOT NULL,
      recovery_notes TEXT NOT NULL,
      available_equipment TEXT NOT NULL,
      ai_comments TEXT NOT NULL,
      onboarding_completed_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      id TEXT PRIMARY KEY NOT NULL,
      theme_mode TEXT NOT NULL,
      week_starts_on TEXT NOT NULL,
      default_rest_seconds INTEGER NOT NULL,
      vibration_enabled INTEGER NOT NULL,
      sound_enabled INTEGER NOT NULL,
      keep_awake_during_workout INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS body_measurements (
      id TEXT PRIMARY KEY NOT NULL,
      measured_at TEXT NOT NULL,
      local_date TEXT NOT NULL,
      weight_kg REAL,
      waist_cm REAL,
      chest_cm REAL,
      biceps_cm REAL,
      body_fat_percent REAL,
      comment TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_body_measurements_measured_at
      ON body_measurements (measured_at);
    CREATE INDEX IF NOT EXISTS idx_body_measurements_local_date
      ON body_measurements (local_date);
  `);
}
