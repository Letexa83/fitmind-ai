import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Миграция 10: иерархия таймера отдыха.
 * - warmup rest + автозапуск после последнего планового подхода в app_settings
 * - rest_policy_json у версии программы (null = наследовать приложение)
 * Существующие пользовательские значения default_rest / auto_start / sound / vibration
 * не перезаписываются.
 * Фотографии сдвинуты на миграцию 011.
 */
export async function applyMigration010(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
PRAGMA foreign_keys = OFF;

CREATE TABLE app_settings_v10 (
  id TEXT PRIMARY KEY NOT NULL,
  theme_mode TEXT NOT NULL,
  week_starts_on TEXT NOT NULL,
  default_rest_seconds INTEGER NOT NULL,
  default_warmup_rest_seconds INTEGER NOT NULL DEFAULT 45,
  vibration_enabled INTEGER NOT NULL,
  sound_enabled INTEGER NOT NULL,
  keep_awake_during_workout INTEGER NOT NULL,
  auto_start_rest_timer INTEGER NOT NULL DEFAULT 1,
  auto_start_rest_after_last_planned INTEGER NOT NULL DEFAULT 0,
  preferred_pool_length_meters INTEGER,
  preferred_swim_stroke TEXT,
  default_dumbbell_weight_step_kg REAL NOT NULL DEFAULT 1,
  readiness_survey_pre_enabled INTEGER NOT NULL DEFAULT 1,
  readiness_survey_post_enabled INTEGER NOT NULL DEFAULT 1,
  suggest_previous_results_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  CHECK (default_rest_seconds BETWEEN 15 AND 600),
  CHECK (default_warmup_rest_seconds BETWEEN 15 AND 600),
  CHECK (vibration_enabled IN (0, 1)),
  CHECK (sound_enabled IN (0, 1)),
  CHECK (keep_awake_during_workout IN (0, 1)),
  CHECK (auto_start_rest_timer IN (0, 1)),
  CHECK (auto_start_rest_after_last_planned IN (0, 1)),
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

INSERT INTO app_settings_v10 (
  id, theme_mode, week_starts_on, default_rest_seconds, default_warmup_rest_seconds,
  vibration_enabled, sound_enabled, keep_awake_during_workout,
  auto_start_rest_timer, auto_start_rest_after_last_planned,
  preferred_pool_length_meters, preferred_swim_stroke,
  default_dumbbell_weight_step_kg, readiness_survey_pre_enabled, readiness_survey_post_enabled,
  suggest_previous_results_enabled, updated_at
)
SELECT
  id, theme_mode, week_starts_on, default_rest_seconds, 45,
  vibration_enabled, sound_enabled, keep_awake_during_workout,
  auto_start_rest_timer, 0,
  preferred_pool_length_meters, preferred_swim_stroke,
  CASE
    WHEN default_dumbbell_weight_step_kg = 0.5 THEN 1
    ELSE default_dumbbell_weight_step_kg
  END,
  readiness_survey_pre_enabled, readiness_survey_post_enabled,
  suggest_previous_results_enabled, updated_at
FROM app_settings;

DROP TABLE app_settings;
ALTER TABLE app_settings_v10 RENAME TO app_settings;

ALTER TABLE program_versions ADD COLUMN rest_policy_json TEXT;

PRAGMA foreign_keys = ON;
`);
}
