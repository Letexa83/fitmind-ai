export const PLANNING_CYCLE_STATUSES = [
  'PLANNED',
  'CURRENT',
  'COMPLETED_PERIOD',
  'TERMINATED_EARLY',
  'ADMIN_CANCELLED',
] as const;

export type PlanningCycleStatus = (typeof PLANNING_CYCLE_STATUSES)[number];

export const PLANNING_CYCLE_STATUS_LABEL: Record<PlanningCycleStatus, string> = {
  PLANNED: 'Запланирован',
  CURRENT: 'Текущий',
  COMPLETED_PERIOD: 'Завершён',
  TERMINATED_EARLY: 'Прекращён',
  ADMIN_CANCELLED: 'Снят с публикации',
};

/** Режимы публикации / перепланирования календаря. */
export const PLANNING_APPLY_MODES = ['continue', 'replace', 'add'] as const;
export type PlanningApplyMode = (typeof PLANNING_APPLY_MODES)[number];

export const PLANNING_APPLY_MODE_LABEL: Record<PlanningApplyMode, string> = {
  continue: 'Продолжить после плана',
  replace: 'Заменить будущий план',
  add: 'Добавить к расписанию',
};
