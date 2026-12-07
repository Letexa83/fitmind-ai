import { z } from 'zod';

import { SWIM_STROKES } from '@/domain/programs/constants';

export const themeModeSchema = z.enum(['light', 'dark', 'system']);
export const weekStartsOnSchema = z.enum(['monday', 'sunday']);

export const appSettingsSchema = z.object({
  id: z.literal('default'),
  themeMode: themeModeSchema,
  weekStartsOn: weekStartsOnSchema,
  /** Отдых после рабочего подхода, сек. */
  defaultRestSeconds: z.number().int().min(15).max(600),
  /** Отдых после разминочного подхода, сек. */
  defaultWarmupRestSeconds: z.number().int().min(15).max(600),
  vibrationEnabled: z.boolean(),
  soundEnabled: z.boolean(),
  keepAwakeDuringWorkout: z.boolean(),
  autoStartRestTimer: z.boolean(),
  /** Запускать отдых после последнего планового рабочего подхода. */
  autoStartRestAfterLastPlanned: z.boolean(),
  preferredPoolLengthMeters: z.number().int().min(1).max(100).nullable(),
  preferredSwimStroke: z.enum(SWIM_STROKES).nullable(),
  defaultDumbbellWeightStepKg: z.number().min(0.25).max(50),
  readinessSurveyPreEnabled: z.boolean(),
  readinessSurveyPostEnabled: z.boolean(),
  suggestPreviousResultsEnabled: z.boolean(),
  updatedAt: z.string().min(1),
});

export type AppSettings = z.infer<typeof appSettingsSchema>;
export type ThemeMode = z.infer<typeof themeModeSchema>;
export type WeekStartsOn = z.infer<typeof weekStartsOnSchema>;
