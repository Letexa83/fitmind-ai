import {
  SCHEDULE_STATUS_COLOR,
  SCHEDULE_STATUS_LABEL,
  type ScheduleStatus,
} from '@/domain/schedule/constants';
import { resolveUserFacingWorkoutStatus } from '@/features/workout/resolve-user-facing-status';
import {
  WORKOUT_STATUS_COLOR,
  WORKOUT_STATUS_ICON,
  WORKOUT_STATUS_LABEL,
  WORKOUT_STATUS_SHORT_LABEL,
  type UserFacingWorkoutStatus,
} from '@/theme/workout-status';

export type ScheduleMark = {
  /** Полная подпись статуса. */
  label: string;
  /** Короткая подпись для клетки недели. */
  shortLabel: string;
  color: string;
  icon?: string;
  userStatus?: UserFacingWorkoutStatus;
};

export function userFacingStatusMark(status: UserFacingWorkoutStatus): ScheduleMark {
  return {
    label: WORKOUT_STATUS_LABEL[status],
    shortLabel: WORKOUT_STATUS_SHORT_LABEL[status],
    color: WORKOUT_STATUS_COLOR[status],
    icon: WORKOUT_STATUS_ICON[status],
    userStatus: status,
  };
}

export function scheduleMark(workout: {
  status: ScheduleStatus;
  isRescheduled: boolean;
}): ScheduleMark {
  const userStatus = resolveUserFacingWorkoutStatus({ scheduleStatus: workout.status });
  const base = userFacingStatusMark(userStatus);

  if (workout.isRescheduled && (workout.status === 'PLANNED' || workout.status === 'IN_PROGRESS')) {
    return {
      ...base,
      label: `${base.label} · перенесена`,
      shortLabel: 'Перенос',
      color: SCHEDULE_STATUS_COLOR.RESCHEDULED_MARK,
    };
  }

  return base;
}

function colorForStatus(status: ScheduleStatus): string {
  if (status === 'EXCLUDED_FROM_PLAN') {
    return SCHEDULE_STATUS_COLOR.EXCLUDED_FROM_PLAN;
  }
  const user = resolveUserFacingWorkoutStatus({ scheduleStatus: status });
  return WORKOUT_STATUS_COLOR[user];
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
    PARTIALLY_COMPLETED: 2,
    ABANDONED: 3,
    MISSED: 4,
    CANCELLED: 5,
    COMPLETED: 6,
    EXCLUDED_FROM_PLAN: 7,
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

const USER_STATUS_MARK_RANK: Record<UserFacingWorkoutStatus, number> = {
  IN_PROGRESS: 0,
  PAUSED: 1,
  PLANNED: 2,
  PARTIALLY_COMPLETED: 3,
  ABANDONED: 4,
  MISSED: 5,
  CANCELLED: 6,
  COMPLETED: 7,
};

/** Индикатор дня по пользовательским статусам (план + свободные факты). */
export function primaryDayActivityMark(
  statuses: readonly UserFacingWorkoutStatus[],
): ScheduleMark | null {
  if (statuses.length === 0) {
    return null;
  }
  const sorted = [...statuses].sort(
    (left, right) => USER_STATUS_MARK_RANK[left] - USER_STATUS_MARK_RANK[right],
  );
  const mark = userFacingStatusMark(sorted[0]!);
  if (statuses.length === 1) {
    return mark;
  }
  return {
    ...mark,
    shortLabel: `${mark.shortLabel}+${statuses.length - 1}`,
  };
}

export function scheduleStatusColor(status: ScheduleStatus): string {
  return colorForStatus(status);
}

export function scheduleStatusLabel(status: ScheduleStatus): string {
  return SCHEDULE_STATUS_LABEL[status];
}
