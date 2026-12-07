import type { SQLiteDatabase } from 'expo-sqlite';

import { listWorkoutSessions } from '@/database/repositories/workout-sessions-repository';
import type { WorkoutSession } from '@/domain/workout/schemas';
import { addLocalDays } from '@/features/schedule/local-dates';
import { loadSessionCardMetrics } from '@/features/workout/session-card-metrics';
import { toLocalDateString } from '@/utils/datetime';

export type HistoryPeriodFilter = '7d' | '30d' | '90d' | 'all';
export type HistoryProgramFilter = 'all' | 'in_program' | 'out_of_program';

export type HistorySessionCard = {
  session: WorkoutSession;
  durationSeconds: number | null;
  durationKnown: boolean;
  workingSets: number;
  activitySummary: string | null;
  plannedCompleted: number | null;
  plannedTotal: number | null;
  programName: string | null;
  cycleNumber: number | null;
};

const HISTORY_STATUSES = new Set([
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'ABANDONED',
]);

function periodFromLocalDate(period: HistoryPeriodFilter, today: string): string | null {
  if (period === 'all') {
    return null;
  }
  const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  return addLocalDays(today, -(days - 1));
}

/**
 * Хронология фактических тренировок для вкладки «Прогресс».
 * Без DISCARDED и без открытых сессий. Сортировка: local_date DESC, затем started_at.
 */
export async function listHistorySessions(
  db: SQLiteDatabase,
  input: {
    period?: HistoryPeriodFilter;
    programFilter?: HistoryProgramFilter;
    today?: string;
  } = {},
): Promise<HistorySessionCard[]> {
  const today = input.today ?? toLocalDateString();
  const period = input.period ?? '30d';
  const programFilter = input.programFilter ?? 'all';
  const fromLocalDate = periodFromLocalDate(period, today);

  const sessions = await listWorkoutSessions(db, {
    fromLocalDate: fromLocalDate ?? undefined,
    toLocalDate: today,
  });

  const filtered = sessions.filter((session) => {
    if (!HISTORY_STATUSES.has(session.status)) {
      return false;
    }
    if (programFilter === 'in_program' && !session.programId) {
      return false;
    }
    if (programFilter === 'out_of_program' && session.programId) {
      return false;
    }
    return true;
  });

  filtered.sort((left, right) => {
    if (left.localDate !== right.localDate) {
      return right.localDate.localeCompare(left.localDate);
    }
    return right.startedAt.localeCompare(left.startedAt);
  });

  const cards: HistorySessionCard[] = [];
  for (const session of filtered) {
    const metrics = await loadSessionCardMetrics(db, session);
    const durationKnown = session.durationSeconds != null;
    cards.push({
      session,
      durationSeconds: durationKnown ? session.durationSeconds : null,
      durationKnown,
      workingSets: metrics.confirmedStrengthSets,
      activitySummary: metrics.activitySummary,
      plannedCompleted: metrics.plannedCompletedCount,
      plannedTotal: metrics.plannedExerciseCount,
      programName: session.planSnapshot.programName,
      cycleNumber: session.planSnapshot.planningCycleNumber,
    });
  }
  return cards;
}
