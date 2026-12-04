import {
  SCHEDULE_STATUS_COLOR,
  SCHEDULE_STATUS_LABEL,
  type ScheduleStatus,
} from '@/domain/schedule/constants';

const SHORT_LABEL: Record<ScheduleStatus, string> = {
  PLANNED: 'План',
  IN_PROGRESS: 'Идёт',
  COMPLETED: 'Готово',
  CANCELLED: 'Отмена',
  MISSED: 'Пропуск',
  EXCLUDED_FROM_PLAN: 'Искл.',
};

export type ScheduleMark = {
  /** Полная подпись статуса. */
  label: string;
  /** Короткая подпись для клетки недели. */
  shortLabel: string;
  color: string;
};

export function scheduleMark(workout: {
  status: ScheduleStatus;
  isRescheduled: boolean;
}): ScheduleMark {
  if (workout.isRescheduled && (workout.status === 'PLANNED' || workout.status === 'IN_PROGRESS')) {
    return {
      label: 'Перенесена',
      shortLabel: 'Перенос',
      color: SCHEDULE_STATUS_COLOR.RESCHEDULED_MARK,
    };
  }

  return {
    label: SCHEDULE_STATUS_LABEL[workout.status],
    shortLabel: SHORT_LABEL[workout.status],
    color: colorForStatus(workout.status),
  };
}

function colorForStatus(status: ScheduleStatus): string {
  if (status === 'COMPLETED') {
    return SCHEDULE_STATUS_COLOR.COMPLETED;
  }
  if (status === 'CANCELLED' || status === 'EXCLUDED_FROM_PLAN') {
    return status === 'EXCLUDED_FROM_PLAN'
      ? SCHEDULE_STATUS_COLOR.EXCLUDED_FROM_PLAN
      : SCHEDULE_STATUS_COLOR.CANCELLED;
  }
  if (status === 'MISSED') {
    return SCHEDULE_STATUS_COLOR.MISSED;
  }
  return SCHEDULE_STATUS_COLOR.PLANNED;
}

/** Что показать в клетке дня, если тренировок несколько. План важнее отмены. */
export function primaryScheduleMark(
  workouts: readonly { status: ScheduleStatus; isRescheduled: boolean }[],
): ScheduleMark | null {
  if (workouts.length === 0) {
    return null;
  }
  const rank: Record<ScheduleStatus, number> = {
    PLANNED: 0,
    IN_PROGRESS: 1,
    MISSED: 2,
    CANCELLED: 3,
    COMPLETED: 4,
    EXCLUDED_FROM_PLAN: 5,
  };
  const sorted = [...workouts].sort((left, right) => rank[left.status] - rank[right.status]);
  const mark = scheduleMark(sorted[0]);
  if (workouts.length === 1) {
    return mark;
  }
  return {
    ...mark,
    shortLabel: `${mark.shortLabel}+${workouts.length - 1}`,
  };
}
