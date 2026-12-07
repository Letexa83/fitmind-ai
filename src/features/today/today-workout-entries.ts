import type { SQLiteDatabase } from 'expo-sqlite';

import {
  findActiveSessionByScheduledWorkoutId,
  listWorkoutSessions,
} from '@/database/repositories/workout-sessions-repository';
import type { WorkoutSession } from '@/domain/workout/schemas';
import type { ScheduledWorkoutView } from '@/features/schedule/load-workout-views';
import { resolveUserFacingWorkoutStatus } from '@/features/workout/resolve-user-facing-status';
import {
  loadSessionCardMetrics,
  type SessionCardMetrics,
} from '@/features/workout/session-card-metrics';
import {
  WORKOUT_STATUS_SORT_RANK,
  type UserFacingWorkoutStatus,
} from '@/theme/workout-status';

export type TodayWorkoutEntry =
  | {
      kind: 'scheduled';
      key: string;
      view: ScheduledWorkoutView;
      session: WorkoutSession | null;
      userStatus: UserFacingWorkoutStatus;
      metrics: SessionCardMetrics | null;
    }
  | {
      kind: 'free';
      key: string;
      session: WorkoutSession;
      userStatus: UserFacingWorkoutStatus;
      metrics: SessionCardMetrics | null;
      /** Если факт связан со слотом на другой дате — дата плана для подписи. */
      linkedPlanDate?: string;
    };

function entryUserStatus(entry: TodayWorkoutEntry): UserFacingWorkoutStatus {
  return entry.userStatus;
}

function tieBreak(left: TodayWorkoutEntry, right: TodayWorkoutEntry): number {
  const leftStarted =
    left.kind === 'free'
      ? left.session.startedAt
      : (left.session?.startedAt ?? left.view.workout.localDate);
  const rightStarted =
    right.kind === 'free'
      ? right.session.startedAt
      : (right.session?.startedAt ?? right.view.workout.localDate);
  if (leftStarted !== rightStarted) {
    return leftStarted < rightStarted ? -1 : 1;
  }
  const leftTitle = left.kind === 'free' ? left.session.title : left.view.templateName;
  const rightTitle = right.kind === 'free' ? right.session.title : right.view.templateName;
  return leftTitle.localeCompare(rightTitle, 'ru');
}

export function sortTodayWorkoutEntries(
  entries: readonly TodayWorkoutEntry[],
): TodayWorkoutEntry[] {
  return [...entries].sort((left, right) => {
    const rankDiff =
      WORKOUT_STATUS_SORT_RANK[entryUserStatus(left)] -
      WORKOUT_STATUS_SORT_RANK[entryUserStatus(right)];
    if (rankDiff !== 0) {
      return rankDiff;
    }
    return tieBreak(left, right);
  });
}

/** Закрытые сессии/слоты — только визуально в сворачиваемом блоке «Сегодня». */
const CLOSED_TODAY_STATUSES = new Set<UserFacingWorkoutStatus>([
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'ABANDONED',
  'CANCELLED',
  'MISSED',
]);

export function isClosedTodayWorkoutStatus(status: UserFacingWorkoutStatus): boolean {
  return CLOSED_TODAY_STATUSES.has(status);
}

export function partitionTodayWorkoutEntries(entries: readonly TodayWorkoutEntry[]): {
  main: TodayWorkoutEntry[];
  /** Завершённые и закрытые (визуально скрыты по умолчанию). */
  closed: TodayWorkoutEntry[];
} {
  const main: TodayWorkoutEntry[] = [];
  const closed: TodayWorkoutEntry[] = [];
  for (const entry of entries) {
    if (isClosedTodayWorkoutStatus(entry.userStatus)) {
      closed.push(entry);
    } else {
      main.push(entry);
    }
  }
  return {
    main: sortTodayWorkoutEntries(main),
    closed: sortTodayWorkoutEntries(closed),
  };
}

/**
 * Единый список карточек «Сегодня»: плановые слоты + свободные сессии дня.
 * Свободные с scheduled_workout_id не дублируются — они уже на слоте.
 */
export async function buildTodayWorkoutEntries(
  db: SQLiteDatabase,
  input: { today: string; todayViews: readonly ScheduledWorkoutView[] },
): Promise<TodayWorkoutEntry[]> {
  const entries: TodayWorkoutEntry[] = [];

  for (const view of input.todayViews) {
    const session = await findActiveSessionByScheduledWorkoutId(db, view.workout.id);
    const userStatus = resolveUserFacingWorkoutStatus({
      scheduleStatus: view.workout.status,
      sessionStatus: session?.status ?? null,
    });
    const metrics =
      session && (session.status === 'IN_PROGRESS' || session.status === 'PAUSED')
        ? await loadSessionCardMetrics(db, session)
        : null;
    entries.push({
      kind: 'scheduled',
      key: `scheduled:${view.workout.id}`,
      view,
      session,
      userStatus,
      metrics,
    });
  }

  const todaySessions = await listWorkoutSessions(db, {
    fromLocalDate: input.today,
    toLocalDate: input.today,
    limit: 40,
  });

  for (const session of todaySessions) {
    if (session.scheduledWorkoutId) {
      continue;
    }
    if (session.status === 'DISCARDED') {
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
    });
  }

  return sortTodayWorkoutEntries(entries);
}
