export const PROGRAM_SCHEDULE_MODES = ['fixed_weekly', 'floating'] as const;
export type ProgramScheduleMode = (typeof PROGRAM_SCHEDULE_MODES)[number];

export const PROGRAM_SCHEDULE_MODE_LABEL: Record<ProgramScheduleMode, string> = {
  fixed_weekly: 'По дням недели',
  floating: 'Плавающий график',
};

export const PROGRAM_VERSION_STATUSES = ['draft', 'published'] as const;
export type ProgramVersionStatus = (typeof PROGRAM_VERSION_STATUSES)[number];

export const PROGRAM_VERSION_STATUS_LABEL: Record<ProgramVersionStatus, string> = {
  draft: 'Черновик',
  published: 'Опубликована',
};

export const PROGRAM_VERSION_SOURCES = ['manual', 'ai'] as const;
export type ProgramVersionSource = (typeof PROGRAM_VERSION_SOURCES)[number];

export const PROGRAM_VERSION_SOURCE_LABEL: Record<ProgramVersionSource, string> = {
  manual: 'Вручную',
  ai: 'ИИ',
};

export const SWIM_STROKES = [
  'breaststroke',
  'freestyle',
  'backstroke',
  'butterfly',
  'mixed',
  'other',
] as const;

export type SwimStroke = (typeof SWIM_STROKES)[number];

export const SWIM_STROKE_LABEL: Record<SwimStroke, string> = {
  breaststroke: 'Брасс',
  freestyle: 'Кроль',
  backstroke: 'На спине',
  butterfly: 'Баттерфляй',
  mixed: 'Смешанный',
  other: 'Другой',
};

export const TREADMILL_MODES = ['walking', 'running', 'mixed'] as const;
export type TreadmillMode = (typeof TREADMILL_MODES)[number];

export const TREADMILL_MODE_LABEL: Record<TreadmillMode, string> = {
  walking: 'Ходьба',
  running: 'Бег',
  mixed: 'Смешанный',
};
