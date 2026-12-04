import type { ScheduleStatus } from '@/domain/schedule/constants';
import { isValidLocalDate } from '@/features/schedule/local-dates';

export type MissedCandidate = {
  status: ScheduleStatus | string;
  localDate: string;
};

/**
 * В пропуск попадают только ещё запланированные тренировки с датой раньше сегодня.
 * Отменённые, уже пропущенные и сегодняшние не выбираются и заново не создаются.
 */
export function selectWorkoutsToMarkMissed<T extends MissedCandidate>(
  workouts: readonly T[],
  today: string,
): T[] {
  if (!isValidLocalDate(today)) {
    return [];
  }
  return workouts.filter(
    (workout) =>
      workout.status === 'PLANNED' &&
      isValidLocalDate(workout.localDate) &&
      workout.localDate < today,
  );
}
