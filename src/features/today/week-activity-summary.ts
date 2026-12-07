import type { SQLiteDatabase } from 'expo-sqlite';

import { listWorkoutSessions } from '@/database/repositories/workout-sessions-repository';
import type { WeekStartsOn } from '@/domain/settings/schemas';
import { listWeekLocalDates } from '@/features/schedule/local-dates';
import { loadScheduledWorkoutViews } from '@/features/schedule/load-workout-views';
import { toLocalDateString } from '@/utils/datetime';

/** Активные назначения недели (не отмена / пропуск / админ-исключение). */
const ACTIVE_SCHEDULE_STATUSES = new Set([
  'PLANNED',
  'IN_PROGRESS',
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'ABANDONED',
]);

const PLANNED_DONE_STATUSES = new Set(['COMPLETED', 'PARTIALLY_COMPLETED']);

export type WeekSchedulePresence =
  | 'none'
  | 'has_upcoming'
  | 'all_done'
  | 'all_cancelled_or_missed';

export type WeekActivitySummary = {
  weekStart: string;
  weekEnd: string;
  /** Все фактические занятия за неделю (по local_date). */
  factSessionCount: number;
  fullyCompletedCount: number;
  partiallyCompletedCount: number;
  freeOrManualCount: number;
  knownDurationSeconds: number | null;
  /** Личная цель из профиля — не знаменатель расписания. */
  personalGoal: number | null;
  /** Действующие календарные назначения недели. */
  scheduledActiveCount: number;
  /** Из них состоявшиеся по плану (COMPLETED / PARTIAL). */
  scheduledDoneCount: number;
  scheduledFullyDoneCount: number;
  scheduledPartiallyDoneCount: number;
  remainingPlannedCount: number;
  cancelledOrMissedCount: number;
  schedulePresence: WeekSchedulePresence;
  hasSchedule: boolean;
};

/**
 * Сводка недели: личная цель ≠ расписание ≠ факт.
 * Знаменатель плана — только реальные назначения, не workoutsPerWeek профиля.
 */
export async function buildWeekActivitySummary(
  db: SQLiteDatabase,
  input: {
    today?: string;
    weekStartsOn: WeekStartsOn;
    personalGoal?: number | null;
  },
): Promise<WeekActivitySummary> {
  const today = input.today ?? toLocalDateString();
  const weekDates = listWeekLocalDates(today, input.weekStartsOn);
  const weekStart = weekDates[0]!;
  const weekEnd = weekDates[6]!;

  const sessions = await listWorkoutSessions(db, {
    fromLocalDate: weekStart,
    toLocalDate: weekEnd,
  });

  const factual = sessions.filter(
    (session) =>
      session.status === 'COMPLETED' ||
      session.status === 'PARTIALLY_COMPLETED' ||
      (session.status === 'ABANDONED' && session.endedAt != null),
  );

  let knownDurationSum = 0;
  let knownDurationCount = 0;
  for (const session of factual) {
    if (session.durationSeconds != null) {
      knownDurationSum += session.durationSeconds;
      knownDurationCount += 1;
    }
  }

  const weekViews = await loadScheduledWorkoutViews(db, {
    queryMode: 'WORKING',
    fromLocalDate: weekStart,
    toLocalDate: weekEnd,
  });
  const scheduled = weekViews.map((view) => view.workout);
  const active = scheduled.filter((row) => ACTIVE_SCHEDULE_STATUSES.has(row.status));
  const cancelledOrMissed = scheduled.filter(
    (row) => row.status === 'CANCELLED' || row.status === 'MISSED',
  );
  const excludedOnly =
    scheduled.length > 0 &&
    scheduled.every((row) => row.status === 'EXCLUDED_FROM_PLAN');

  const scheduledDone = active.filter((row) => PLANNED_DONE_STATUSES.has(row.status));
  const remainingPlannedCount = active.filter(
    (row) => row.status === 'PLANNED' || row.status === 'IN_PROGRESS',
  ).length;

  let schedulePresence: WeekSchedulePresence = 'none';
  if (active.length > 0) {
    if (remainingPlannedCount > 0) {
      schedulePresence = 'has_upcoming';
    } else {
      schedulePresence = 'all_done';
    }
  } else if (cancelledOrMissed.length > 0 && !excludedOnly) {
    schedulePresence = 'all_cancelled_or_missed';
  } else {
    schedulePresence = 'none';
  }

  const linkedScheduledIds = new Set(
    factual
      .map((session) => session.scheduledWorkoutId)
      .filter((id): id is string => Boolean(id)),
  );

  // Факт по плану: назначения со статусом done (источник календаря, без двойного счёта сессий).
  const scheduledFullyDoneCount = scheduledDone.filter(
    (row) => row.status === 'COMPLETED',
  ).length;
  const scheduledPartiallyDoneCount = scheduledDone.filter(
    (row) => row.status === 'PARTIALLY_COMPLETED',
  ).length;

  const freeOrManual = factual.filter(
    (session) =>
      session.source === 'FREE' ||
      session.source === 'MANUAL' ||
      (session.scheduledWorkoutId == null && session.source !== 'SCHEDULED'),
  );

  // Не дублировать: свободные без слота + плановые done из календаря
  // (сессии SCHEDULED уже отражены в scheduledDone).
  void linkedScheduledIds;

  return {
    weekStart,
    weekEnd,
    factSessionCount: factual.length,
    fullyCompletedCount: factual.filter((session) => session.status === 'COMPLETED').length,
    partiallyCompletedCount: factual.filter(
      (session) => session.status === 'PARTIALLY_COMPLETED',
    ).length,
    freeOrManualCount: freeOrManual.length,
    knownDurationSeconds: knownDurationCount > 0 ? knownDurationSum : null,
    personalGoal: input.personalGoal ?? null,
    scheduledActiveCount: active.length,
    scheduledDoneCount: scheduledDone.length,
    scheduledFullyDoneCount,
    scheduledPartiallyDoneCount,
    remainingPlannedCount,
    cancelledOrMissedCount: cancelledOrMissed.length,
    schedulePresence,
    hasSchedule: active.length > 0,
  };
}
