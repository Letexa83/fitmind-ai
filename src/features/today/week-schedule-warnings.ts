import type { SQLiteDatabase } from 'expo-sqlite';

import { getActiveProgram } from '@/database/repositories/programs-repository';
import { listWorkoutSessions } from '@/database/repositories/workout-sessions-repository';
import type { ScheduledWorkout } from '@/domain/schedule/schemas';
import { addLocalDays, currentWeekBounds } from '@/features/schedule/local-dates';
import { loadScheduledWorkoutViews } from '@/features/schedule/load-workout-views';
import { peekFloatingQueue } from '@/features/schedule/schedule-floating';
import { toLocalDateString } from '@/utils/datetime';
import { formatDisplayDate } from '@/utils/display-date';

export type WeekScheduleWarningKind =
  | 'current_empty'
  | 'next_empty'
  | 'current_all_cancelled'
  | 'next_all_cancelled'
  | 'no_active_program';

export type WeekScheduleWarning = {
  kind: WeekScheduleWarningKind;
  weekStart: string;
  weekEnd: string;
  title: string;
  detail: string;
  actionLabel: string;
  actionTarget: 'program' | 'calendar';
};

type WeekBucket = {
  start: string;
  end: string;
  scheduled: ScheduledWorkout[];
};

const DONE_STATUSES = new Set(['COMPLETED', 'PARTIALLY_COMPLETED', 'ABANDONED']);
const UPCOMING_STATUSES = new Set(['PLANNED', 'IN_PROGRESS']);
const CANCELLED_LIKE = new Set(['CANCELLED', 'MISSED']);

function mondayWeekBounds(anchor: string): { start: string; end: string } {
  return currentWeekBounds(anchor, 'monday');
}

function classifyWeek(scheduled: ScheduledWorkout[]): {
  hasPublished: boolean;
  hasUpcoming: boolean;
  allCancelledLike: boolean;
  allDone: boolean;
} {
  const published = scheduled.filter((row) => row.status !== 'EXCLUDED_FROM_PLAN');
  const upcoming = published.filter((row) => UPCOMING_STATUSES.has(row.status));
  const cancelledLike = published.filter((row) => CANCELLED_LIKE.has(row.status));
  const done = published.filter((row) => DONE_STATUSES.has(row.status));
  return {
    hasPublished: published.length > 0,
    hasUpcoming: upcoming.length > 0,
    allCancelledLike:
      published.length > 0 && cancelledLike.length === published.length,
    allDone: published.length > 0 && done.length === published.length && upcoming.length === 0,
  };
}

/**
 * Предупреждения о неделе: пн–вс локально.
 * Не считает EXCLUDED расписанием; FREE/MANUAL — активность, не план.
 */
export async function buildWeekScheduleWarnings(
  db: SQLiteDatabase,
  input?: { today?: string },
): Promise<WeekScheduleWarning[]> {
  const today = input?.today ?? toLocalDateString();
  const current = mondayWeekBounds(today);
  const nextStart = addLocalDays(current.end, 1);
  const next = mondayWeekBounds(nextStart);

  const views = await loadScheduledWorkoutViews(db, {
    queryMode: 'WORKING',
    fromLocalDate: current.start,
    toLocalDate: next.end,
  });

  const buckets: WeekBucket[] = [
    {
      start: current.start,
      end: current.end,
      scheduled: views
        .filter((view) => view.workout.localDate >= current.start && view.workout.localDate <= current.end)
        .map((view) => view.workout),
    },
    {
      start: next.start,
      end: next.end,
      scheduled: views
        .filter((view) => view.workout.localDate >= next.start && view.workout.localDate <= next.end)
        .map((view) => view.workout),
    },
  ];

  const activeProgram = await getActiveProgram(db);
  const warnings: WeekScheduleWarning[] = [];

  if (!activeProgram) {
    const factSessions = await listWorkoutSessions(db, {
      fromLocalDate: current.start,
      toLocalDate: today,
    });
    const onlyFreeOrManual =
      factSessions.filter(
        (session) =>
          session.status !== 'DISCARDED' &&
          (session.source === 'FREE' || session.source === 'MANUAL'),
      ).length > 0 &&
      factSessions.every(
        (session) =>
          session.status === 'DISCARDED' ||
          session.source === 'FREE' ||
          session.source === 'MANUAL',
      );
    if (!onlyFreeOrManual) {
      warnings.push({
        kind: 'no_active_program',
        weekStart: current.start,
        weekEnd: current.end,
        title: 'Нет активной программы',
        detail: 'Создайте программу или расписание, если планируете регулярные тренировки.',
        actionLabel: 'Перейти к планированию',
        actionTarget: 'program',
      });
    }
  }

  for (const [index, bucket] of buckets.entries()) {
    const isCurrent = index === 0;
    const classified = classifyWeek(bucket.scheduled);

    if (classified.allDone) {
      continue;
    }

    if (activeProgram?.scheduleMode === 'floating' && isCurrent) {
      const queue = await peekFloatingQueue(db);
      if (classified.hasUpcoming || queue != null) {
        continue;
      }
    }

    if (!classified.hasPublished) {
      warnings.push({
        kind: isCurrent ? 'current_empty' : 'next_empty',
        weekStart: bucket.start,
        weekEnd: bucket.end,
        title: isCurrent
          ? 'Текущая неделя не спланирована'
          : 'Следующая неделя не спланирована',
        detail: `${formatDisplayDate(bucket.start)} — ${formatDisplayDate(bucket.end)}`,
        actionLabel: 'Перейти к планированию',
        actionTarget: activeProgram?.scheduleMode === 'floating' ? 'calendar' : 'program',
      });
      continue;
    }

    if (classified.allCancelledLike) {
      warnings.push({
        kind: isCurrent ? 'current_all_cancelled' : 'next_all_cancelled',
        weekStart: bucket.start,
        weekEnd: bucket.end,
        title: isCurrent
          ? 'Все тренировки текущей недели отменены'
          : 'Все тренировки следующей недели отменены',
        detail: 'Можно перепланировать неделю, а не начинать с нуля.',
        actionLabel: 'Перейти к планированию',
        actionTarget: 'calendar',
      });
      continue;
    }

    // Есть опубликованный план и незавершённые слоты — предупреждение об «отсутствии» не нужно.
  }

  return warnings;
}
