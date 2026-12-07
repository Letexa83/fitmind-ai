import { addLocalDays, isValidLocalDate, weekdayOfLocalDate } from '@/features/schedule/local-dates';

export type ProgramPeriod = {
  startDate: string;
  endDate: string;
  durationDays: number;
};

export type FixedTemplateWeekdays = {
  logicalTemplateId: string;
  name?: string;
  weekdays: readonly number[];
};

export type EnumeratedFixedWorkout = {
  logicalTemplateId: string;
  originalLocalDate: string;
  weekday: number;
};

export type FixedScheduleSummary = {
  period: ProgramPeriod;
  workouts: EnumeratedFixedWorkout[];
  firstWorkoutDate: string | null;
  lastWorkoutDate: string | null;
  totalCount: number;
  countsByMonth: Record<string, number>;
  countsByLogicalTemplate: Record<string, number>;
};

/**
 * Период конечной программы: окончание = начало + продолжительность − 1.
 */
export function resolveProgramPeriod(
  startDate: string,
  durationDays: number,
): ProgramPeriod {
  if (!isValidLocalDate(startDate)) {
    throw new Error('Дата начала программы задана неверно.');
  }
  if (!Number.isInteger(durationDays) || durationDays < 1) {
    throw new Error('Продолжительность программы должна быть целым числом от 1 дня.');
  }
  return {
    startDate,
    endDate: addLocalDays(startDate, durationDays - 1),
    durationDays,
  };
}

/**
 * Все даты тренировок фиксированного графика в периоде [start…end] включительно.
 * Дни без назначенного шаблона — отдых (слот не создаётся).
 */
export function enumerateFixedWorkoutDates(
  period: ProgramPeriod,
  templates: readonly FixedTemplateWeekdays[],
): EnumeratedFixedWorkout[] {
  if (!isValidLocalDate(period.startDate) || !isValidLocalDate(period.endDate)) {
    return [];
  }
  if (period.endDate < period.startDate) {
    return [];
  }

  const workouts: EnumeratedFixedWorkout[] = [];
  let cursor = period.startDate;
  while (cursor <= period.endDate) {
    const weekday = weekdayOfLocalDate(cursor);
    for (const template of templates) {
      if (!template.weekdays.includes(weekday)) {
        continue;
      }
      workouts.push({
        logicalTemplateId: template.logicalTemplateId,
        originalLocalDate: cursor,
        weekday,
      });
    }
    cursor = addLocalDays(cursor, 1);
  }
  return workouts;
}

export function summarizeFixedSchedule(
  period: ProgramPeriod,
  templates: readonly FixedTemplateWeekdays[],
): FixedScheduleSummary {
  const workouts = enumerateFixedWorkoutDates(period, templates);
  const countsByMonth: Record<string, number> = {};
  const countsByLogicalTemplate: Record<string, number> = {};

  for (const workout of workouts) {
    const monthKey = workout.originalLocalDate.slice(0, 7);
    countsByMonth[monthKey] = (countsByMonth[monthKey] ?? 0) + 1;
    countsByLogicalTemplate[workout.logicalTemplateId] =
      (countsByLogicalTemplate[workout.logicalTemplateId] ?? 0) + 1;
  }

  return {
    period,
    workouts,
    firstWorkoutDate: workouts[0]?.originalLocalDate ?? null,
    lastWorkoutDate: workouts[workouts.length - 1]?.originalLocalDate ?? null,
    totalCount: workouts.length,
    countsByMonth,
    countsByLogicalTemplate,
  };
}

/** Скользящий горизонт для бессрочного цикла: окно от якоря длиной horizonDays. */
export function resolveRollingWindow(
  today: string,
  startDate: string | null,
  horizonDays: number,
): ProgramPeriod {
  if (!isValidLocalDate(today)) {
    throw new Error('Текущая дата задана неверно.');
  }
  if (!Number.isInteger(horizonDays) || horizonDays < 1) {
    throw new Error('Горизонт планирования должен быть целым числом от 1 дня.');
  }
  const windowStart =
    startDate !== null && isValidLocalDate(startDate) && startDate > today ? startDate : today;
  return resolveProgramPeriod(windowStart, horizonDays);
}
