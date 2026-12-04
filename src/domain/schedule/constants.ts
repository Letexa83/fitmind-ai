export const SCHEDULE_STATUSES = [
  'PLANNED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'MISSED',
  'EXCLUDED_FROM_PLAN',
] as const;

export type ScheduleStatus = (typeof SCHEDULE_STATUSES)[number];

export const SCHEDULE_EVENT_TYPES = [
  'CREATED',
  'RESCHEDULED',
  'CANCELLED',
  'RESTORED',
  'MARKED_MISSED',
  'REASON_UPDATED',
  'SWAPPED',
  'SEQUENCE_ADVANCED',
  'PROGRAM_VERSION_UPDATED',
  'STARTED',
  'COMPLETED',
  'PROGRAM_UNPUBLISHED',
  'SCHEDULE_REGENERATED',
  'EXCLUDED_FROM_PLAN',
  'PROGRAM_ARCHIVED',
  'ADMINISTRATIVE_CORRECTION',
] as const;

export type ScheduleEventType = (typeof SCHEDULE_EVENT_TYPES)[number];

export const SCHEDULE_EVENT_TYPE_LABEL: Record<ScheduleEventType, string> = {
  CREATED: 'Создана',
  RESCHEDULED: 'Перенесена',
  CANCELLED: 'Отменена',
  RESTORED: 'Восстановлена',
  MARKED_MISSED: 'Отмечена пропущенной',
  REASON_UPDATED: 'Уточнена причина',
  SWAPPED: 'Обмен датами',
  SEQUENCE_ADVANCED: 'Очередь сдвинута',
  PROGRAM_VERSION_UPDATED: 'Обновлена версия программы',
  STARTED: 'Начата',
  COMPLETED: 'Завершена',
  PROGRAM_UNPUBLISHED: 'Снятие с публикации',
  SCHEDULE_REGENERATED: 'Перепланирование календаря',
  EXCLUDED_FROM_PLAN: 'Исключена из плана',
  PROGRAM_ARCHIVED: 'Программа архивирована',
  ADMINISTRATIVE_CORRECTION: 'Административное исправление',
};

export const SCHEDULE_EVENT_SOURCES = ['user', 'system', 'ai'] as const;
export type ScheduleEventSource = (typeof SCHEDULE_EVENT_SOURCES)[number];

/** Откуда появилась строка календаря. */
export const SCHEDULE_ORIGINS = ['generated', 'manual'] as const;
export type ScheduleOrigin = (typeof SCHEDULE_ORIGINS)[number];

export const SCHEDULE_ORIGIN_LABEL: Record<ScheduleOrigin, string> = {
  generated: 'Создана автоматически',
  manual: 'Создана вручную',
};

export const REASON_CATEGORIES = [
  'organizational',
  'physical_recovery',
  'motivation_emotion',
  'planned_change',
  'other',
  'unknown',
] as const;

export type ReasonCategory = (typeof REASON_CATEGORIES)[number];

export const SYSTEM_SCHEDULE_REASONS = [
  { code: 'WORK', name: 'Рабочая занятость', category: 'organizational' },
  { code: 'FAMILY', name: 'Семейные обстоятельства', category: 'organizational' },
  { code: 'NO_TIME', name: 'Недостаток времени', category: 'organizational' },
  {
    code: 'PHYSICAL_FATIGUE',
    name: 'Физическая усталость',
    category: 'physical_recovery',
  },
  { code: 'SLEEP_DEFICIT', name: 'Недостаток сна', category: 'physical_recovery' },
  { code: 'POOR_HEALTH', name: 'Плохое самочувствие', category: 'physical_recovery' },
  { code: 'PAIN', name: 'Боль или дискомфорт', category: 'physical_recovery' },
  {
    code: 'LOW_MOTIVATION',
    name: 'Отсутствие мотивации',
    category: 'motivation_emotion',
  },
  {
    code: 'EMOTIONAL_FATIGUE',
    name: 'Эмоциональная усталость',
    category: 'motivation_emotion',
  },
  { code: 'TRAVEL', name: 'Поездка или командировка', category: 'organizational' },
  {
    code: 'GYM_UNAVAILABLE',
    name: 'Недоступность спортзала',
    category: 'organizational',
  },
  {
    code: 'WEATHER',
    name: 'Погодные или транспортные обстоятельства',
    category: 'organizational',
  },
  {
    code: 'PLANNED_RECOVERY',
    name: 'Осознанный дополнительный отдых',
    category: 'planned_change',
  },
  {
    code: 'SCHEDULE_CONFLICT',
    name: 'Конфликт расписания',
    category: 'organizational',
  },
  { code: 'OTHER', name: 'Другая причина', category: 'other' },
  {
    code: 'NOT_DISCLOSED',
    name: 'Не хочу указывать причину',
    category: 'unknown',
  },
] as const;

export const SCHEDULE_STATUS_LABEL: Record<ScheduleStatus, string> = {
  PLANNED: 'Запланирована',
  IN_PROGRESS: 'Выполняется',
  COMPLETED: 'Выполнена',
  CANCELLED: 'Отменена',
  MISSED: 'Пропущена',
  EXCLUDED_FROM_PLAN: 'Исключена из плана',
};

export const SCHEDULE_STATUS_COLOR = {
  PLANNED: '#2563EB',
  RESCHEDULED_MARK: '#A78BFA',
  COMPLETED: '#22C55E',
  CANCELLED: '#9CA3AF',
  MISSED: '#D97706',
  EXCLUDED_FROM_PLAN: '#6B7280',
  REST: 'transparent',
} as const;
