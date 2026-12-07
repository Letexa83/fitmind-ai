import type { SQLiteDatabase } from 'expo-sqlite';

import { listScheduledWorkouts } from '@/database/repositories/scheduled-workouts-repository';
import type { ScheduleStatus } from '@/domain/schedule/constants';
import type { WeekStartsOn } from '@/domain/settings/schemas';
import { currentWeekBounds } from '@/features/schedule/local-dates';

export type WeekScheduleCounts = {
  planned: number;
  cancelled: number;
  missed: number;
  rescheduled: number;
};

type WeekStatWorkout = {
  status: ScheduleStatus | string;
  isRescheduled: boolean;
};

/**
 * Только календарные счётчики. Объём, минуты и дистанции сюда не входят:
 * выполненных подходов на этом этапе ещё нет.
 */
export function computeWeekScheduleCounts(workouts: readonly WeekStatWorkout[]): WeekScheduleCounts {
  const counts: WeekScheduleCounts = {
    planned: 0,
    cancelled: 0,
    missed: 0,
    rescheduled: 0,
  };

  for (const workout of workouts) {
    // Административные исключения не считаются отказами от тренировок.
    if (workout.status === 'EXCLUDED_FROM_PLAN') {
      continue;
    }
    if (workout.status === 'PLANNED') {
      counts.planned += 1;
    } else if (workout.status === 'CANCELLED') {
      counts.cancelled += 1;
    } else if (workout.status === 'MISSED') {
      counts.missed += 1;
    }
    if (workout.isRescheduled) {
      counts.rescheduled += 1;
    }
  }

  return counts;
}

export async function loadWeekScheduleCounts(
  db: SQLiteDatabase,
  input: {
    today: string;
    weekStartsOn: WeekStartsOn;
    programId?: string;
  },
): Promise<WeekScheduleCounts> {
  const bounds = currentWeekBounds(input.today, input.weekStartsOn);
  const workouts = await listScheduledWorkouts(db, {
    queryMode: 'WORKING',
    fromLocalDate: bounds.start,
    toLocalDate: bounds.end,
    programId: input.programId,
  });
  return computeWeekScheduleCounts(workouts);
}
