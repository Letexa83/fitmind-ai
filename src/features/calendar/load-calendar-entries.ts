import type { SQLiteDatabase } from 'expo-sqlite';

import { getScheduledWorkout } from '@/database/repositories/scheduled-workouts-repository';
import { listWorkoutSessions } from '@/database/repositories/workout-sessions-repository';
import type { ScheduleQueryMode } from '@/domain/schedule/query-modes';
import {
  loadScheduledWorkoutViews,
  type ScheduledWorkoutView,
} from '@/features/schedule/load-workout-views';
import {
  sortTodayWorkoutEntries,
  type TodayWorkoutEntry,
} from '@/features/today/today-workout-entries';
import { resolveUserFacingWorkoutStatus } from '@/features/workout/resolve-user-facing-status';
import { loadSessionCardMetrics } from '@/features/workout/session-card-metrics';
import type { UserFacingWorkoutStatus } from '@/theme/workout-status';

/** Фильтр вида записей календаря (не путать с program/cycle). */
export type CalendarEntryKindFilter = 'all' | 'scheduled' | 'free';

export type CalendarWorkoutEntry = TodayWorkoutEntry & {
  /** Локальная дата, на которой карточка показывается в сетке. */
  displayLocalDate: string;
  /**
   * Факт на другой дате, чем плановый слот (сессия связана со слотом).
   * Не свободная тренировка; в фильтре «Только свободные» не показывается.
   */
  linkedPlanDate?: string;
};

export type BuildCalendarEntriesInput = {
  fromLocalDate: string;
  toLocalDate: string;
  queryMode?: ScheduleQueryMode;
  programId?: string | null;
  planningCycleId?: string | null;
  entryKind?: CalendarEntryKindFilter;
};

function includeScheduled(kind: CalendarEntryKindFilter): boolean {
  return kind === 'all' || kind === 'scheduled';
}

function includeFree(kind: CalendarEntryKindFilter): boolean {
  return kind === 'all' || kind === 'free';
}

/**
 * Единый список календаря: плановые слоты + независимые фактические сессии.
 * Не создаёт scheduled_workouts. DISCARDED не включаются.
 */
export async function buildCalendarWorkoutEntries(
  db: SQLiteDatabase,
  input: BuildCalendarEntriesInput,
): Promise<CalendarWorkoutEntry[]> {
  const entryKind = input.entryKind ?? 'all';
  const programId = input.programId ?? null;
  const planningCycleId = input.planningCycleId ?? null;
  const programOrCycleFilter = Boolean(programId || planningCycleId);

  const entries: CalendarWorkoutEntry[] = [];
  const scheduledById = new Map<string, ScheduledWorkoutView>();

  if (includeScheduled(entryKind)) {
    const views = await loadScheduledWorkoutViews(db, {
      queryMode: input.queryMode ?? 'WORKING',
      fromLocalDate: input.fromLocalDate,
      toLocalDate: input.toLocalDate,
      programId: programId ?? undefined,
      planningCycleId: planningCycleId ?? undefined,
    });
    for (const view of views) {
      scheduledById.set(view.workout.id, view);
    }
  }

  const sessions = await listWorkoutSessions(db, {
    fromLocalDate: input.fromLocalDate,
    toLocalDate: input.toLocalDate,
    limit: 500,
  });

  const sessionByScheduledId = new Map<string, (typeof sessions)[number]>();
  for (const session of sessions) {
    if (session.status === 'DISCARDED') {
      continue;
    }
    if (session.scheduledWorkoutId) {
      const prev = sessionByScheduledId.get(session.scheduledWorkoutId);
      if (!prev || session.startedAt > prev.startedAt) {
        sessionByScheduledId.set(session.scheduledWorkoutId, session);
      }
    }
  }

  if (includeScheduled(entryKind)) {
    for (const view of scheduledById.values()) {
      const session = sessionByScheduledId.get(view.workout.id) ?? null;
      const userStatus = resolveUserFacingWorkoutStatus({
        scheduleStatus: view.workout.status,
        sessionStatus: session?.status ?? null,
      });
      const metrics =
        session &&
        (session.status === 'IN_PROGRESS' ||
          session.status === 'PAUSED' ||
          session.status === 'COMPLETED' ||
          session.status === 'PARTIALLY_COMPLETED' ||
          session.status === 'ABANDONED')
          ? await loadSessionCardMetrics(db, session)
          : null;
      entries.push({
        kind: 'scheduled',
        key: `scheduled:${view.workout.id}`,
        view,
        session,
        userStatus,
        metrics,
        displayLocalDate: view.workout.localDate,
      });
    }
  }

  // Независимые факты (FREE / MANUAL без слота) и факты на дате, отличной от плана.
  for (const session of sessions) {
    if (session.status === 'DISCARDED') {
      continue;
    }

    if (!session.scheduledWorkoutId) {
      if (!includeFree(entryKind)) {
        continue;
      }
      // При фильтре программы/цикла свободные не показываем.
      if (programOrCycleFilter) {
        continue;
      }
      const userStatus = resolveUserFacingWorkoutStatus({
        sessionStatus: session.status,
      });
      const metrics = await loadSessionCardMetrics(db, session);
      entries.push({
        kind: 'free',
        key: `free:${session.id}`,
        session,
        userStatus,
        metrics,
        displayLocalDate: session.localDate,
      });
      continue;
    }

    // Связанная сессия на другой локальной дате, чем слот — карточка факта на дате проведения.
    if (!includeScheduled(entryKind)) {
      continue;
    }
    let planDate = scheduledById.get(session.scheduledWorkoutId)?.workout.localDate ?? null;
    if (!planDate) {
      const slot = await getScheduledWorkout(db, session.scheduledWorkoutId);
      planDate = slot?.localDate ?? null;
    }
    if (!planDate || planDate === session.localDate) {
      continue;
    }
    if (programOrCycleFilter) {
      const view = scheduledById.get(session.scheduledWorkoutId);
      if (!view) {
        continue;
      }
    }
    const userStatus = resolveUserFacingWorkoutStatus({
      sessionStatus: session.status,
    });
    const metrics = await loadSessionCardMetrics(db, session);
    entries.push({
      kind: 'free',
      key: `linked-fact:${session.id}`,
      session,
      userStatus,
      metrics,
      displayLocalDate: session.localDate,
      linkedPlanDate: planDate,
    });
  }

  return sortCalendarEntries(entries);
}

/** Подпись свободной / факт-на-другой-дате карточки. */
export function freeWorkoutSubtitle(entry: {
  linkedPlanDate?: string;
}): string {
  if (entry.linkedPlanDate) {
    return `Факт · план на ${entry.linkedPlanDate}`;
  }
  return 'Вне программы';
}

export function sortCalendarEntries(
  entries: readonly CalendarWorkoutEntry[],
): CalendarWorkoutEntry[] {
  const sorted = sortTodayWorkoutEntries(entries);
  return sorted as CalendarWorkoutEntry[];
}

export function entriesForLocalDate(
  entries: readonly CalendarWorkoutEntry[],
  localDate: string,
): CalendarWorkoutEntry[] {
  return entries.filter((entry) => entry.displayLocalDate === localDate);
}

/** Статусы для индикатора дня без двойного учёта связанного факта на той же дате. */
export function userStatusesForDayIndicator(
  entries: readonly CalendarWorkoutEntry[],
): UserFacingWorkoutStatus[] {
  return entries
    .filter((entry) => !entry.linkedPlanDate || entry.displayLocalDate !== entry.linkedPlanDate)
    .map((entry) => entry.userStatus);
}
