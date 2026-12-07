import type { SQLiteDatabase } from 'expo-sqlite';

import { createDefaultAppSettings } from '@/domain/settings/defaults';
import { appSettingsSchema, type AppSettings } from '@/domain/settings/schemas';

type SettingsRow = {
  id: string;
  theme_mode: string;
  week_starts_on: string;
  default_rest_seconds: number;
  default_warmup_rest_seconds: number;
  vibration_enabled: number;
  sound_enabled: number;
  keep_awake_during_workout: number;
  auto_start_rest_timer: number;
  auto_start_rest_after_last_planned: number;
  preferred_pool_length_meters: number | null;
  preferred_swim_stroke: string | null;
  default_dumbbell_weight_step_kg: number;
  readiness_survey_pre_enabled: number;
  readiness_survey_post_enabled: number;
  suggest_previous_results_enabled: number;
  updated_at: string;
};

function mapRow(row: SettingsRow): AppSettings {
  return appSettingsSchema.parse({
    id: 'default',
    themeMode: row.theme_mode,
    weekStartsOn: row.week_starts_on,
    defaultRestSeconds: row.default_rest_seconds,
    defaultWarmupRestSeconds: row.default_warmup_rest_seconds,
    vibrationEnabled: row.vibration_enabled === 1,
    soundEnabled: row.sound_enabled === 1,
    keepAwakeDuringWorkout: row.keep_awake_during_workout === 1,
    autoStartRestTimer: row.auto_start_rest_timer === 1,
    autoStartRestAfterLastPlanned: row.auto_start_rest_after_last_planned === 1,
    preferredPoolLengthMeters: row.preferred_pool_length_meters,
    preferredSwimStroke: row.preferred_swim_stroke,
    defaultDumbbellWeightStepKg: row.default_dumbbell_weight_step_kg,
    readinessSurveyPreEnabled: row.readiness_survey_pre_enabled === 1,
    readinessSurveyPostEnabled: row.readiness_survey_post_enabled === 1,
    suggestPreviousResultsEnabled: row.suggest_previous_results_enabled === 1,
    updatedAt: row.updated_at,
  });
}

export async function getAppSettings(db: SQLiteDatabase): Promise<AppSettings> {
  const row = await db.getFirstAsync<SettingsRow>(
    `SELECT * FROM app_settings WHERE id = 'default' LIMIT 1`,
  );

  if (!row) {
    const defaults = createDefaultAppSettings();
    await saveAppSettings(db, defaults);
    return defaults;
  }

  return mapRow(row);
}

export async function saveAppSettings(db: SQLiteDatabase, settings: AppSettings): Promise<void> {
  const parsed = appSettingsSchema.parse(settings);

  await db.runAsync(
    `INSERT INTO app_settings (
      id, theme_mode, week_starts_on, default_rest_seconds, default_warmup_rest_seconds,
      vibration_enabled, sound_enabled, keep_awake_during_workout,
      auto_start_rest_timer, auto_start_rest_after_last_planned,
      preferred_pool_length_meters, preferred_swim_stroke,
      default_dumbbell_weight_step_kg, readiness_survey_pre_enabled, readiness_survey_post_enabled,
      suggest_previous_results_enabled, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      theme_mode = excluded.theme_mode,
      week_starts_on = excluded.week_starts_on,
      default_rest_seconds = excluded.default_rest_seconds,
      default_warmup_rest_seconds = excluded.default_warmup_rest_seconds,
      vibration_enabled = excluded.vibration_enabled,
      sound_enabled = excluded.sound_enabled,
      keep_awake_during_workout = excluded.keep_awake_during_workout,
      auto_start_rest_timer = excluded.auto_start_rest_timer,
      auto_start_rest_after_last_planned = excluded.auto_start_rest_after_last_planned,
      preferred_pool_length_meters = excluded.preferred_pool_length_meters,
      preferred_swim_stroke = excluded.preferred_swim_stroke,
      default_dumbbell_weight_step_kg = excluded.default_dumbbell_weight_step_kg,
      readiness_survey_pre_enabled = excluded.readiness_survey_pre_enabled,
      readiness_survey_post_enabled = excluded.readiness_survey_post_enabled,
      suggest_previous_results_enabled = excluded.suggest_previous_results_enabled,
      updated_at = excluded.updated_at`,
    parsed.id,
    parsed.themeMode,
    parsed.weekStartsOn,
    parsed.defaultRestSeconds,
    parsed.defaultWarmupRestSeconds,
    parsed.vibrationEnabled ? 1 : 0,
    parsed.soundEnabled ? 1 : 0,
    parsed.keepAwakeDuringWorkout ? 1 : 0,
    parsed.autoStartRestTimer ? 1 : 0,
    parsed.autoStartRestAfterLastPlanned ? 1 : 0,
    parsed.preferredPoolLengthMeters,
    parsed.preferredSwimStroke,
    parsed.defaultDumbbellWeightStepKg,
    parsed.readinessSurveyPreEnabled ? 1 : 0,
    parsed.readinessSurveyPostEnabled ? 1 : 0,
    parsed.suggestPreviousResultsEnabled ? 1 : 0,
    parsed.updatedAt,
  );
}
