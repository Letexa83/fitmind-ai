import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Миграция 9: настройка «предлагать предыдущие результаты».
 * Существующие значения пользователя не перезаписываются.
 * Фотографии остаются на миграции 012.
 */
export async function applyMigration009(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
PRAGMA foreign_keys = OFF;

CREATE TABLE app_settings_v9 (
  id TEXT PRIMARY KEY NOT NULL,
  theme_mode TEXT NOT NULL,
  week_starts_on TEXT NOT NULL,
  default_rest_seconds INTEGER NOT NULL,
  vibration_enabled INTEGER NOT NULL,
  sound_enabled INTEGER NOT NULL,
  keep_awake_during_workout INTEGER NOT NULL,
  auto_start_rest_timer INTEGER NOT NULL DEFAULT 1,
  preferred_pool_length_meters INTEGER,
  preferred_swim_stroke TEXT,
  default_dumbbell_weight_step_kg REAL NOT NULL DEFAULT 0.5,
  readiness_survey_pre_enabled INTEGER NOT NULL DEFAULT 1,
  readiness_survey_post_enabled INTEGER NOT NULL DEFAULT 1,
  suggest_previous_results_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  CHECK (default_rest_seconds BETWEEN 15 AND 600),
  CHECK (vibration_enabled IN (0, 1)),
  CHECK (sound_enabled IN (0, 1)),
  CHECK (keep_awake_during_workout IN (0, 1)),
  CHECK (auto_start_rest_timer IN (0, 1)),
  CHECK (
    preferred_pool_length_meters IS NULL
    OR preferred_pool_length_meters BETWEEN 1 AND 100
  ),
  CHECK (
    preferred_swim_stroke IS NULL
    OR preferred_swim_stroke IN (
      'breaststroke', 'freestyle', 'backstroke', 'butterfly', 'mixed', 'other'
    )
  ),
  CHECK (default_dumbbell_weight_step_kg > 0 AND default_dumbbell_weight_step_kg <= 50),
  CHECK (readiness_survey_pre_enabled IN (0, 1)),
  CHECK (readiness_survey_post_enabled IN (0, 1)),
  CHECK (suggest_previous_results_enabled IN (0, 1))
);

INSERT INTO app_settings_v9 (
  id, theme_mode, week_starts_on, default_rest_seconds, vibration_enabled,
  sound_enabled, keep_awake_during_workout,
  auto_start_rest_timer, preferred_pool_length_meters, preferred_swim_stroke,
  default_dumbbell_weight_step_kg, readiness_survey_pre_enabled, readiness_survey_post_enabled,
  suggest_previous_results_enabled, updated_at
)
SELECT
  id, theme_mode, week_starts_on, default_rest_seconds, vibration_enabled,
  sound_enabled, keep_awake_during_workout,
  auto_start_rest_timer, preferred_pool_length_meters, preferred_swim_stroke,
  default_dumbbell_weight_step_kg, readiness_survey_pre_enabled, readiness_survey_post_enabled,
  1, updated_at
FROM app_settings;

DROP TABLE app_settings;
ALTER TABLE app_settings_v9 RENAME TO app_settings;

PRAGMA foreign_keys = ON;
`);
}
