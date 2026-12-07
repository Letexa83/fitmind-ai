/**
 * Пользовательские статусы упражнений внутри сессии (UI).
 * Не дублируют SQLite: ACTIVE/PAUSED вычисляются на экране.
 */

export const USER_FACING_EXERCISE_STATUSES = [
  'ACTIVE',
  'PAUSED',
  'NOT_STARTED',
  'COMPLETED',
  'PARTIAL',
  'SKIPPED',
  'REPLACED',
] as const;

export type UserFacingExerciseStatus = (typeof USER_FACING_EXERCISE_STATUSES)[number];

/** Переиспользуем шкалу статусов тренировок FitMind AI. */
export const EXERCISE_STATUS_COLOR: Record<UserFacingExerciseStatus, string> = {
  ACTIVE: '#3B82F6',
  /** Существующий цвет паузы приложения. */
  PAUSED: '#F59E0B',
  NOT_STARTED: '#94A3B8',
  COMPLETED: '#22C55E',
  PARTIAL: '#FBBF24',
  SKIPPED: '#64748B',
  REPLACED: '#FB923C',
};

export const EXERCISE_STATUS_LABEL: Record<UserFacingExerciseStatus, string> = {
  ACTIVE: 'Активное упражнение',
  PAUSED: 'Приостановлено',
  NOT_STARTED: 'Не начато',
  COMPLETED: 'Завершено',
  PARTIAL: 'Частично завершено',
  SKIPPED: 'Пропущено',
  REPLACED: 'Заменено',
};

export const EXERCISE_STATUS_ICON: Record<UserFacingExerciseStatus, string> = {
  ACTIVE: 'play-circle',
  PAUSED: 'pause-circle',
  NOT_STARTED: 'circle',
  COMPLETED: 'check-circle',
  PARTIAL: 'progress-check',
  SKIPPED: 'debug-step-over',
  REPLACED: 'swap-horizontal',
};

export const HIDDEN_WORKOUT_ITEM_STATUSES = [
  'COMPLETED',
  'PARTIAL',
  'SKIPPED',
  'REPLACED',
] as const;
