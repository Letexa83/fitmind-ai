import type { ScheduleStatus } from '@/domain/schedule/constants';
import type { WorkoutSessionStatus } from '@/domain/workout/constants';
import type { UserFacingWorkoutStatus } from '@/theme/workout-status';

/**
 * Единый пользовательский статус для карточки.
 * Приоритет у фактической сессии; календарные статусы не переписываются в SQLite.
 */
export function resolveUserFacingWorkoutStatus(input: {
  scheduleStatus?: ScheduleStatus | null;
  sessionStatus?: WorkoutSessionStatus | null;
}): UserFacingWorkoutStatus {
  const session = input.sessionStatus ?? null;
  if (session === 'PAUSED') {
    return 'PAUSED';
  }
  if (session === 'IN_PROGRESS') {
    return 'IN_PROGRESS';
  }
  if (session === 'COMPLETED') {
    return 'COMPLETED';
  }
  if (session === 'PARTIALLY_COMPLETED') {
    return 'PARTIALLY_COMPLETED';
  }
  if (session === 'ABANDONED') {
    return 'ABANDONED';
  }

  const schedule = input.scheduleStatus ?? null;
  if (schedule === 'IN_PROGRESS') {
    return 'IN_PROGRESS';
  }
  if (schedule === 'COMPLETED') {
    return 'COMPLETED';
  }
  if (schedule === 'PARTIALLY_COMPLETED') {
    return 'PARTIALLY_COMPLETED';
  }
  if (schedule === 'ABANDONED') {
    return 'ABANDONED';
  }
  if (schedule === 'CANCELLED' || schedule === 'EXCLUDED_FROM_PLAN') {
    return 'CANCELLED';
  }
  if (schedule === 'MISSED') {
    return 'MISSED';
  }
  return 'PLANNED';
}
