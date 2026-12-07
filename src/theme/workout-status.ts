/**
 * Единая палитра и метаданные пользовательских статусов тренировок.
 * Цвет статуса ≠ цвет программы; не дублировать константы в экранах.
 */

export const USER_FACING_WORKOUT_STATUSES = [
  'PLANNED',
  'IN_PROGRESS',
  'PAUSED',
  'PARTIALLY_COMPLETED',
  'COMPLETED',
  'ABANDONED',
  'CANCELLED',
  'MISSED',
] as const;

export type UserFacingWorkoutStatus = (typeof USER_FACING_WORKOUT_STATUSES)[number];

/** Цвета для тёмной темы (и как базовая шкала статусов в приложении). */
export const WORKOUT_STATUS_COLOR: Record<UserFacingWorkoutStatus, string> = {
  PLANNED: '#94A3B8',
  IN_PROGRESS: '#3B82F6',
  /** Согласованный цвет паузы (warning палитры приложения). */
  PAUSED: '#F59E0B',
  PARTIALLY_COMPLETED: '#FBBF24',
  COMPLETED: '#22C55E',
  ABANDONED: '#FB923C',
  CANCELLED: '#F87171',
  MISSED: '#64748B',
};

export const WORKOUT_STATUS_LABEL: Record<UserFacingWorkoutStatus, string> = {
  PLANNED: 'Запланирована',
  IN_PROGRESS: 'Выполняется',
  PAUSED: 'На паузе',
  PARTIALLY_COMPLETED: 'Частично выполнена',
  COMPLETED: 'Выполнена',
  ABANDONED: 'Прервана',
  CANCELLED: 'Отменена',
  MISSED: 'Пропущена',
};

export const WORKOUT_STATUS_SHORT_LABEL: Record<UserFacingWorkoutStatus, string> = {
  PLANNED: 'План',
  IN_PROGRESS: 'Идёт',
  PAUSED: 'Пауза',
  PARTIALLY_COMPLETED: 'Частич.',
  COMPLETED: 'Готово',
  ABANDONED: 'Прерв.',
  CANCELLED: 'Отмена',
  MISSED: 'Пропуск',
};

/** Иконки MaterialCommunityIcons. */
export const WORKOUT_STATUS_ICON: Record<UserFacingWorkoutStatus, string> = {
  PLANNED: 'calendar-clock',
  IN_PROGRESS: 'play-circle-outline',
  PAUSED: 'pause-circle-outline',
  PARTIALLY_COMPLETED: 'progress-check',
  COMPLETED: 'check-circle-outline',
  ABANDONED: 'close-circle-outline',
  CANCELLED: 'cancel',
  MISSED: 'calendar-remove',
};

/** Порядок карточек на «Сегодня» (меньше — выше). COMPLETED — в отдельном блоке. */
export const WORKOUT_STATUS_SORT_RANK: Record<UserFacingWorkoutStatus, number> = {
  IN_PROGRESS: 0,
  PAUSED: 1,
  PLANNED: 2,
  PARTIALLY_COMPLETED: 3,
  ABANDONED: 4,
  MISSED: 5,
  CANCELLED: 6,
  COMPLETED: 7,
};

export const ACTIVE_WORKOUT_BORDER_COLOR = '#3B82F6';
