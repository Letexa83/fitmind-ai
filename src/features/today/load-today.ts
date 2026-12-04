import type { SQLiteDatabase } from 'expo-sqlite';

import { getActiveProgram } from '@/database/repositories/programs-repository';
import type { Program } from '@/domain/programs/schemas';
import type { WeekStartsOn } from '@/domain/settings/schemas';
import { resolvePlanningHorizonDays } from '@/features/schedule/horizon-plan';
import { addLocalDays, listWeekLocalDates } from '@/features/schedule/local-dates';
import {
  loadScheduledWorkoutViews,
  type ScheduledWorkoutView,
} from '@/features/schedule/load-workout-views';
import {
  computeWeekScheduleCounts,
  type WeekScheduleCounts,
} from '@/features/schedule/week-stats';

export type TodayDashboard = {
  today: string;
  activeProgram: Program | null;
  todayWorkouts: ScheduledWorkoutView[];
  nearest: ScheduledWorkoutView | null;
  missedCount: number;
  weekCounts: WeekScheduleCounts;
  weekDates: string[];
  weekWorkouts: ScheduledWorkoutView[];
};

export async function loadTodayDashboard(
  db: SQLiteDatabase,
  input: { today: string; weekStartsOn: WeekStartsOn },
): Promise<TodayDashboard> {
  const activeProgram = await getActiveProgram(db);
  const weekDates = listWeekLocalDates(input.today, input.weekStartsOn);
  const weekStart = weekDates[0];
  const weekEnd = weekDates[6];
  if (!weekStart || !weekEnd) {
    throw new Error('Не удалось построить текущую неделю.');
  }
  const weekWorkouts = activeProgram
    ? await loadScheduledWorkoutViews(db, {
        fromLocalDate: weekStart,
        toLocalDate: weekEnd,
        programId: activeProgram.id,
      })
    : [];
  const todayWorkouts = weekWorkouts.filter((view) => view.workout.localDate === input.today);
  const missedCount = weekWorkouts.filter((view) => view.workout.status === 'MISSED').length;
  const nearestInWeek =
    weekWorkouts.find(
      (view) => view.workout.status === 'PLANNED' && view.workout.localDate > input.today,
    ) ?? null;

  let nearest = nearestInWeek;
  if (!nearest && activeProgram) {
    const horizonDays = resolvePlanningHorizonDays(activeProgram);
    const upcoming = await loadScheduledWorkoutViews(db, {
      fromLocalDate: addLocalDays(input.today, 1),
      toLocalDate: addLocalDays(input.today, horizonDays),
      programId: activeProgram.id,
    });
    nearest = upcoming.find((view) => view.workout.status === 'PLANNED') ?? null;
  }

  return {
    today: input.today,
    activeProgram,
    todayWorkouts,
    nearest,
    missedCount,
    weekCounts: computeWeekScheduleCounts(weekWorkouts.map((view) => view.workout)),
    weekDates,
    weekWorkouts,
  };
}
