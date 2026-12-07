import { SCHEDULE_STATUSES, type ScheduleStatus } from '@/domain/schedule/constants';

/**
 * Явные режимы выборки календарных событий.
 * Нельзя полагаться на «undefined = всё»: для ALL нужен отдельный режим.
 */
export const SCHEDULE_QUERY_MODES = [
  'WORKING',
  'ACTIVE_FUTURE',
  'ADMIN_HISTORY',
  'ALL',
] as const;

export type ScheduleQueryMode = (typeof SCHEDULE_QUERY_MODES)[number];

/** Рабочий календарь: актуальное расписание и значимая пользовательская история. */
export const WORKING_CALENDAR_STATUSES: readonly ScheduleStatus[] = [
  'PLANNED',
  'IN_PROGRESS',
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'ABANDONED',
  'CANCELLED',
  'MISSED',
];

/** Действующая будущая нагрузка для предложения даты и конфликтов. */
export const ACTIVE_FUTURE_STATUSES: readonly ScheduleStatus[] = ['PLANNED', 'IN_PROGRESS'];

/** Административно исключённые события. */
export const ADMIN_HISTORY_STATUSES: readonly ScheduleStatus[] = ['EXCLUDED_FROM_PLAN'];

export function statusesForQueryMode(mode: ScheduleQueryMode): readonly ScheduleStatus[] | null {
  switch (mode) {
    case 'WORKING':
      return WORKING_CALENDAR_STATUSES;
    case 'ACTIVE_FUTURE':
      return ACTIVE_FUTURE_STATUSES;
    case 'ADMIN_HISTORY':
      return ADMIN_HISTORY_STATUSES;
    case 'ALL':
      return null; // без фильтра по статусу — все записи SCHEDULE_STATUSES
    default: {
      const _exhaustive: never = mode;
      return _exhaustive;
    }
  }
}

void SCHEDULE_STATUSES;
