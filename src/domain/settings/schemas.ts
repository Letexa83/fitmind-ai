import { z } from 'zod';

export const themeModeSchema = z.enum(['light', 'dark', 'system']);
export const weekStartsOnSchema = z.enum(['monday', 'sunday']);

export const appSettingsSchema = z.object({
  id: z.literal('default'),
  themeMode: themeModeSchema,
  weekStartsOn: weekStartsOnSchema,
  defaultRestSeconds: z.number().int().min(15).max(600),
  vibrationEnabled: z.boolean(),
  soundEnabled: z.boolean(),
  keepAwakeDuringWorkout: z.boolean(),
  updatedAt: z.string().min(1),
});

export type AppSettings = z.infer<typeof appSettingsSchema>;
export type ThemeMode = z.infer<typeof themeModeSchema>;
export type WeekStartsOn = z.infer<typeof weekStartsOnSchema>;
