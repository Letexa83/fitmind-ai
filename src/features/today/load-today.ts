import type { SQLiteDatabase } from 'expo-sqlite';

import { getActiveProgram } from '@/database/repositories/programs-repository';
import type { Program } from '@/domain/programs/schemas';
import type { WeekStartsOn } from '@/domain/settings/schemas';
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

function sortTodayViews(views: ScheduledWorkoutView[]): ScheduledWorkoutView[] {
  return [...views].sort((left, right) => {
    // Времени слота пока нет — стабильный порядок по имени программы и id.
    const byProgram = left.programName.localeCompare(right.programName, 'ru');
    if (byProgram !== 0) {
      return byProgram;
    }
    return left.workout.id.localeCompare(right.workout.id);
  });
}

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

  // Рабочий календарь всех программ в видимой неделе.
  const weekWorkouts = await loadScheduledWorkoutViews(db, {
    queryMode: 'WORKING',
    fromLocalDate: weekStart,
    toLocalDate: weekEnd,
  });
  const todayWorkouts = sortTodayViews(
    weekWorkouts.filter((view) => view.workout.localDate === input.today),
  );
  const missedCount = weekWorkouts.filter((view) => view.workout.status === 'MISSED').length;
  const nearestInWeek =
    weekWorkouts.find(
      (view) => view.workout.status === 'PLANNED' && view.workout.localDate > input.today,
    ) ?? null;

  let nearest = nearestInWeek;
  if (!nearest) {
    const upcoming = await loadScheduledWorkoutViews(db, {
      queryMode: 'ACTIVE_FUTURE',
      fromLocalDate: addLocalDays(input.today, 1),
      toLocalDate: '9999-12-31',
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
