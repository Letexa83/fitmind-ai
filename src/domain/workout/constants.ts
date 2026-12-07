/** Источник создания фактической сессии. */
export const WORKOUT_SESSION_SOURCES = ['SCHEDULED', 'FREE', 'MANUAL'] as const;
export type WorkoutSessionSource = (typeof WORKOUT_SESSION_SOURCES)[number];

export const WORKOUT_SESSION_SOURCE_LABEL: Record<WorkoutSessionSource, string> = {
  SCHEDULED: 'По плану',
  FREE: 'Свободная',
  MANUAL: 'Внесена задним числом',
};

/** Жизненный цикл фактической сессии. */
export const WORKOUT_SESSION_STATUSES = [
  'IN_PROGRESS',
  'PAUSED',
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'ABANDONED',
  'DISCARDED',
] as const;
export type WorkoutSessionStatus = (typeof WORKOUT_SESSION_STATUSES)[number];

export const WORKOUT_SESSION_STATUS_LABEL: Record<WorkoutSessionStatus, string> = {
  IN_PROGRESS: 'Выполняется',
  PAUSED: 'Пауза',
  COMPLETED: 'Завершена',
  PARTIALLY_COMPLETED: 'Частично выполнена',
  ABANDONED: 'Прервана',
  DISCARDED: 'Аннулирована',
};

export const OPEN_WORKOUT_SESSION_STATUSES: readonly WorkoutSessionStatus[] = [
  'IN_PROGRESS',
  'PAUSED',
];

export const TERMINAL_WORKOUT_SESSION_STATUSES: readonly WorkoutSessionStatus[] = [
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'ABANDONED',
  'DISCARDED',
];

export const WORKOUT_ITEM_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'COMPLETED',
  'PARTIAL',
  'SKIPPED',
  'REPLACED',
] as const;
export type WorkoutItemStatus = (typeof WORKOUT_ITEM_STATUSES)[number];

export const WORKOUT_ITEM_STATUS_LABEL: Record<WorkoutItemStatus, string> = {
  NOT_STARTED: 'Не начато',
  IN_PROGRESS: 'Выполняется',
  COMPLETED: 'Выполнено',
  PARTIAL: 'Частично',
  SKIPPED: 'Пропущено',
  REPLACED: 'Заменено',
};

export const WORKOUT_ITEM_ADD_SOURCES = ['FROM_PLAN', 'ADDED', 'REPLACEMENT'] as const;
export type WorkoutItemAddSource = (typeof WORKOUT_ITEM_ADD_SOURCES)[number];

export const STRENGTH_SET_TYPES = ['WARMUP', 'WORKING'] as const;
export type StrengthSetType = (typeof STRENGTH_SET_TYPES)[number];

export const STRENGTH_SET_STATUSES = ['PLANNED', 'CONFIRMED', 'CANCELLED'] as const;
export type StrengthSetStatus = (typeof STRENGTH_SET_STATUSES)[number];

/**
 * Происхождение числового значения ввода.
 * Предложенные значения нельзя считать выполненными до CONFIRMED.
 */
export const VALUE_ORIGINS = [
  'ABSENT',
  'FROM_PLAN',
  'FROM_PREVIOUS',
  'USER_EDIT',
  'CONFIRMED',
] as const;
export type ValueOrigin = (typeof VALUE_ORIGINS)[number];

export const WEIGHT_ACCOUNTING_MODES = [
  'PER_DUMBBELL',
  'PAIR_TOTAL',
  'STACK',
  'BARBELL_WITH_BAR',
  'ADDED_WEIGHT',
  'BODYWEIGHT',
  'COUNTERWEIGHT',
  'UNSUPPORTED',
] as const;
export type WeightAccountingMode = (typeof WEIGHT_ACCOUNTING_MODES)[number];

export const WEIGHT_ACCOUNTING_MODE_LABEL: Record<WeightAccountingMode, string> = {
  PER_DUMBBELL: 'Вес одной гантели',
  PAIR_TOTAL: 'Суммарный вес гантелей',
  STACK: 'Вес грузового блока',
  BARBELL_WITH_BAR: 'Вес штанги вместе с грифом',
  ADDED_WEIGHT: 'Дополнительный вес',
  BODYWEIGHT: 'Собственный вес',
  COUNTERWEIGHT: 'Вес противовеса',
  UNSUPPORTED: 'Вес (уточните способ учёта)',
};

export const WORKOUT_SESSION_EVENT_TYPES = [
  'STARTED',
  'PAUSED',
  'RESUMED',
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'ABANDONED',
  'DISCARDED',
  'REOPENED',
  'ITEM_ADDED',
  'ITEM_REPLACED',
  'ITEM_SKIPPED',
  'EQUIPMENT_CHANGED',
  'SET_CONFIRMED',
  'SET_EDITED',
  'CARDIO_SAVED',
  'MANUAL_EDIT',
  'SCHEDULE_LINKED',
  'REST_TIMER_STARTED',
  'REST_TIMER_STOPPED',
] as const;
export type WorkoutSessionEventType = (typeof WORKOUT_SESSION_EVENT_TYPES)[number];

export const REST_TIMER_STATUSES = ['RUNNING', 'PAUSED', 'COMPLETED', 'CANCELLED'] as const;
export type RestTimerStatus = (typeof REST_TIMER_STATUSES)[number];

export const CARDIO_SESSION_STATUSES = ['PLANNED', 'CONFIRMED', 'CANCELLED'] as const;
export type CardioSessionStatus = (typeof CARDIO_SESSION_STATUSES)[number];

export const CARDIO_TOTALS_SOURCES = ['AGGREGATE', 'SEGMENTS'] as const;
export type CardioTotalsSource = (typeof CARDIO_TOTALS_SOURCES)[number];

export const CARDIO_SEGMENT_PRESETS = [
  'warmup',
  'main',
  'cooldown',
  'custom',
] as const;
export type CardioSegmentPreset = (typeof CARDIO_SEGMENT_PRESETS)[number];

export const CARDIO_SEGMENT_PRESET_LABEL: Record<CardioSegmentPreset, string> = {
  warmup: 'Разминка',
  main: 'Основная дистанция',
  cooldown: 'Заминка',
  custom: 'Сегмент',
};

/** Версия JSON-схемы снимка плана. */
export const PLAN_SNAPSHOT_SCHEMA_VERSION = 1 as const;
