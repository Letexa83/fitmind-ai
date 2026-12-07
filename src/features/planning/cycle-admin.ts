import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getPlanningCycle,
  listPlanningCyclesByProgram,
  updatePlanningCycle,
} from '@/database/repositories/planning-cycles-repository';
import {
  listScheduleEventReasons,
  listScheduleEvents,
} from '@/database/repositories/schedule-events-repository';
import {
  deleteScheduledWorkout,
  listScheduledWorkouts,
  listScheduledWorkoutsByCycle,
  updateScheduledWorkout,
} from '@/database/repositories/scheduled-workouts-repository';
import { getProgram, listPrograms } from '@/database/repositories/programs-repository';
import type { PlanningCycle } from '@/domain/planning/schemas';
import { scheduledWorkoutSchema } from '@/domain/schedule/schemas';
import { appendScheduleEvent } from '@/features/schedule/event-draft';
import { countSessionsForCycle } from '@/features/workout/protect-history';
import { formatDisplayDate } from '@/utils/display-date';
import { nowIsoUtc, toLocalDateString } from '@/utils/datetime';

const SIGNIFICANT_EVENT_TYPES = new Set([
  'CANCELLED',
  'RESCHEDULED',
  'RESTORED',
  'REASON_UPDATED',
  'STARTED',
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'ABANDONED',
  'REOPENED',
  'MANUAL_RESULT_ENTERED',
]);

export type CycleStats = {
  cycle: PlanningCycle;
  programName: string;
  /** Действующие PLANNED + IN_PROGRESS. */
  activePlanned: number;
  /** Предстоящие: PLANNED/IN_PROGRESS с датой >= сегодня. */
  upcomingPlanned: number;
  cancelled: number;
  rescheduled: number;
  completed: number;
  excluded: number;
  firstWorkoutDate: string | null;
  lastWorkoutDate: string | null;
};

export type CycleDeletionAssessment = {
  canDelete: boolean;
  reasons: string[];
  workoutCount: number;
  technicalEventCount: number;
  significantHistory: boolean;
};

export async function listCycleStatsForProgram(
  db: SQLiteDatabase,
  programId: string,
): Promise<CycleStats[]> {
  const program = await getProgram(db, programId);
  const cycles = await listPlanningCyclesByProgram(db, programId);
  const result: CycleStats[] = [];
  const today = toLocalDateString();
  for (const cycle of cycles) {
    const workouts = await listScheduledWorkoutsByCycle(db, cycle.id);
    const activePlanned = workouts.filter(
      (workout) => workout.status === 'PLANNED' || workout.status === 'IN_PROGRESS',
    ).length;
    const upcomingPlanned = workouts.filter(
      (workout) =>
        (workout.status === 'PLANNED' || workout.status === 'IN_PROGRESS') &&
        workout.localDate >= today,
    ).length;
    const cancelled = workouts.filter((workout) => workout.status === 'CANCELLED').length;
    const rescheduled = workouts.filter((workout) => workout.isRescheduled).length;
    const completed = workouts.filter(
      (workout) =>
        workout.status === 'COMPLETED' ||
        workout.status === 'PARTIALLY_COMPLETED' ||
        workout.status === 'ABANDONED',
    ).length;
    const excluded = workouts.filter((workout) => workout.status === 'EXCLUDED_FROM_PLAN').length;
    const activeDates = workouts
      .filter((workout) => workout.status !== 'EXCLUDED_FROM_PLAN')
      .map((workout) => workout.localDate)
      .sort();
    result.push({
      cycle,
      programName: program?.name ?? 'Программа',
      activePlanned,
      upcomingPlanned,
      cancelled,
      rescheduled,
      completed,
      excluded,
      firstWorkoutDate: activeDates[0] ?? null,
      lastWorkoutDate: activeDates[activeDates.length - 1] ?? null,
    });
  }
  return result;
}

export async function assessCycleDeletion(
  db: SQLiteDatabase,
  cycleId: string,
): Promise<CycleDeletionAssessment> {
  const cycle = await getPlanningCycle(db, cycleId);
  if (!cycle) {
    throw new Error('Тренировочный цикл не найден.');
  }
  const workouts = await listScheduledWorkoutsByCycle(db, cycleId);
  const reasons: string[] = [];
  let significantHistory = false;
  let technicalEventCount = 0;

  const factSessions = await countSessionsForCycle(db, cycleId);
  if (factSessions > 0) {
    return {
      canDelete: false,
      reasons: [`Есть фактические тренировки (${factSessions}).`],
      workoutCount: workouts.length,
      technicalEventCount: 0,
      significantHistory: true,
    };
  }

  for (const workout of workouts) {
    if (
      workout.status === 'IN_PROGRESS' ||
      workout.status === 'COMPLETED' ||
      workout.status === 'PARTIALLY_COMPLETED' ||
      workout.status === 'ABANDONED'
    ) {
      significantHistory = true;
      reasons.push('Есть начатые или завершённые тренировки.');
      break;
    }
    if (workout.isRescheduled) {
      significantHistory = true;
      reasons.push('Есть пользовательские переносы.');
      break;
    }
    if (workout.status === 'CANCELLED') {
      significantHistory = true;
      reasons.push('Есть пользовательские отмены.');
      break;
    }
    const events = await listScheduleEvents(db, workout.id);
    for (const event of events) {
      if (SIGNIFICANT_EVENT_TYPES.has(event.eventType)) {
        const eventReasons = await listScheduleEventReasons(db, event.id);
        if (event.eventType === 'MARKED_MISSED' && eventReasons.length === 0) {
          technicalEventCount += 1;
          continue;
        }
        significantHistory = true;
        reasons.push('Есть значимые события истории календаря.');
        break;
      }
      technicalEventCount += 1;
    }
    if (significantHistory) {
      break;
    }
  }

  return {
    canDelete: !significantHistory,
    reasons: significantHistory ? reasons : [],
    workoutCount: workouts.length,
    technicalEventCount,
    significantHistory,
  };
}

export async function deleteCycleCompletely(
  db: SQLiteDatabase,
  cycleId: string,
): Promise<{ deletedWorkouts: number }> {
  const assessment = await assessCycleDeletion(db, cycleId);
  if (!assessment.canDelete) {
    throw new Error(
      `Цикл нельзя удалить: ${assessment.reasons.join(' ')} Снимите его с публикации.`,
    );
  }
  const cycle = await getPlanningCycle(db, cycleId);
  if (!cycle) {
    throw new Error('Тренировочный цикл не найден.');
  }

  let deletedWorkouts = 0;
  await db.withTransactionAsync(async () => {
    const workouts = await listScheduledWorkoutsByCycle(db, cycleId);
    for (const workout of workouts) {
      await deleteScheduledWorkout(db, workout.id);
      deletedWorkouts += 1;
    }
    await db.runAsync('DELETE FROM planning_cycles WHERE id = ?', cycleId);
  });

  return { deletedWorkouts };
}

export async function unpublishCycle(
  db: SQLiteDatabase,
  cycleId: string,
): Promise<{ excludedCount: number }> {
  const cycle = await getPlanningCycle(db, cycleId);
  if (!cycle) {
    throw new Error('Тренировочный цикл не найден.');
  }
  const today = toLocalDateString();
  const now = nowIsoUtc();
  let excludedCount = 0;

  await db.withTransactionAsync(async () => {
    const workouts = await listScheduledWorkoutsByCycle(db, cycleId);
    for (const workout of workouts) {
      if (workout.status !== 'PLANNED' || workout.localDate < today) {
        continue;
      }
      await updateScheduledWorkout(
        db,
        scheduledWorkoutSchema.parse({
          ...workout,
          status: 'EXCLUDED_FROM_PLAN',
          updatedAt: now,
        }),
      );
      await appendScheduleEvent(db, {
        scheduledWorkoutId: workout.id,
        eventType: 'EXCLUDED_FROM_PLAN',
        source: 'user',
        now,
        fromStatus: 'PLANNED',
        toStatus: 'EXCLUDED_FROM_PLAN',
        fromLocalDate: workout.localDate,
        toLocalDate: workout.localDate,
        comment: 'Снятие цикла с публикации',
      });
      excludedCount += 1;
    }
    await updatePlanningCycle(db, {
      ...cycle,
      status: 'ADMIN_CANCELLED',
      updatedAt: now,
      comment: cycle.comment
        ? `${cycle.comment}\nСнят с публикации.`
        : 'Снят с публикации.',
    });
  });

  return { excludedCount };
}

export type CalendarDiagnostics = {
  programCount: number;
  cycleCount: number;
  activeWorkoutCount: number;
  excludedCount: number;
  cancelledCycles: number;
  suspiciousCycleGroups: {
    programId: string;
    programName: string;
    cycleIds: string[];
    overlapDates: number;
  }[];
  safeDeleteCycleIds: string[];
};

export async function diagnoseCalendar(db: SQLiteDatabase): Promise<CalendarDiagnostics> {
  const programs = await listPrograms(db, { includeArchived: true });
  let cycleCount = 0;
  let cancelledCycles = 0;
  let activeWorkoutCount = 0;
  let excludedCount = 0;
  const safeDeleteCycleIds: string[] = [];
  const suspiciousCycleGroups: CalendarDiagnostics['suspiciousCycleGroups'] = [];

  for (const program of programs) {
    const cycles = await listPlanningCyclesByProgram(db, program.id);
    cycleCount += cycles.length;
    const openOrRecent = cycles.filter(
      (cycle) =>
        cycle.status === 'CURRENT' ||
        cycle.status === 'PLANNED' ||
        cycle.status === 'COMPLETED_PERIOD',
    );

    for (const cycle of cycles) {
      if (cycle.status === 'ADMIN_CANCELLED' || cycle.status === 'TERMINATED_EARLY') {
        cancelledCycles += 1;
      }
      const workouts = await listScheduledWorkoutsByCycle(db, cycle.id);
      activeWorkoutCount += workouts.filter(
        (workout) => workout.status === 'PLANNED' || workout.status === 'IN_PROGRESS',
      ).length;
      excludedCount += workouts.filter(
        (workout) => workout.status === 'EXCLUDED_FROM_PLAN',
      ).length;
      const assessment = await assessCycleDeletion(db, cycle.id);
      if (assessment.canDelete) {
        safeDeleteCycleIds.push(cycle.id);
      }
    }

    if (openOrRecent.length >= 2) {
      const dateSets = await Promise.all(
        openOrRecent.map(async (cycle) => {
          const workouts = await listScheduledWorkouts(db, {
            queryMode: 'ACTIVE_FUTURE',
            fromLocalDate: '0001-01-01',
            toLocalDate: '9999-12-31',
            planningCycleId: cycle.id,
          });
          return new Set(workouts.map((workout) => workout.localDate));
        }),
      );
      let overlapDates = 0;
      const first = dateSets[0];
      if (first) {
        for (const date of first) {
          if (dateSets.every((set) => set.has(date))) {
            overlapDates += 1;
          }
        }
      }
      if (overlapDates > 0) {
        suspiciousCycleGroups.push({
          programId: program.id,
          programName: program.name,
          cycleIds: openOrRecent.map((cycle) => cycle.id),
          overlapDates,
        });
      }
    }
  }

  return {
    programCount: programs.length,
    cycleCount,
    activeWorkoutCount,
    excludedCount,
    cancelledCycles,
    suspiciousCycleGroups,
    safeDeleteCycleIds,
  };
}

export type ClearFutureScope = 'cycle' | 'program' | 'all';

export type ClearFuturePreview = {
  scope: ClearFutureScope;
  fromLocalDate: string;
  excludeCount: number;
  protectedCount: number;
  cycleIds: string[];
  summary: string;
};

export async function previewClearFuture(
  db: SQLiteDatabase,
  input: {
    scope: ClearFutureScope;
    fromLocalDate?: string;
    cycleId?: string;
    programId?: string;
  },
): Promise<ClearFuturePreview> {
  const fromLocalDate = input.fromLocalDate ?? toLocalDateString();
  const workouts = await listScheduledWorkouts(db, {
    queryMode: 'ALL',
    fromLocalDate,
    toLocalDate: '9999-12-31',
    programId: input.scope === 'program' ? input.programId : undefined,
    planningCycleId: input.scope === 'cycle' ? input.cycleId : undefined,
  });

  let excludeCount = 0;
  let protectedCount = 0;
  const cycleIds = new Set<string>();
  for (const workout of workouts) {
    cycleIds.add(workout.planningCycleId);
    if (
      workout.status === 'IN_PROGRESS' ||
      workout.status === 'COMPLETED' ||
      workout.status === 'PARTIALLY_COMPLETED' ||
      workout.status === 'ABANDONED'
    ) {
      protectedCount += 1;
      continue;
    }
    if (workout.isRescheduled || workout.status === 'CANCELLED') {
      protectedCount += 1;
      continue;
    }
    if (workout.status === 'PLANNED') {
      excludeCount += 1;
    }
  }

  return {
    scope: input.scope,
    fromLocalDate,
    excludeCount,
    protectedCount,
    cycleIds: [...cycleIds],
    summary: `С ${formatDisplayDate(fromLocalDate)}: исключить ${excludeCount}, защищено ${protectedCount}. Циклов: ${cycleIds.size}.`,
  };
}

export async function applyClearFuture(
  db: SQLiteDatabase,
  input: {
    scope: ClearFutureScope;
    fromLocalDate?: string;
    cycleId?: string;
    programId?: string;
    expectedExcludeCount: number;
  },
): Promise<{ excludedCount: number }> {
  const preview = await previewClearFuture(db, input);
  if (preview.excludeCount !== input.expectedExcludeCount) {
    throw new Error('Календарь изменился. Обновите предварительный расчёт очистки.');
  }
  const now = nowIsoUtc();
  let excludedCount = 0;

  await db.withTransactionAsync(async () => {
    const workouts = await listScheduledWorkouts(db, {
      queryMode: 'ALL',
      fromLocalDate: preview.fromLocalDate,
      toLocalDate: '9999-12-31',
      programId: input.scope === 'program' ? input.programId : undefined,
      planningCycleId: input.scope === 'cycle' ? input.cycleId : undefined,
    });

    for (const workout of workouts) {
      if (workout.status !== 'PLANNED') {
        continue;
      }
      if (workout.isRescheduled) {
        continue;
      }
      await updateScheduledWorkout(
        db,
        scheduledWorkoutSchema.parse({
          ...workout,
          status: 'EXCLUDED_FROM_PLAN',
          updatedAt: now,
        }),
      );
      await appendScheduleEvent(db, {
        scheduledWorkoutId: workout.id,
        eventType: 'EXCLUDED_FROM_PLAN',
        source: 'user',
        now,
        fromStatus: 'PLANNED',
        toStatus: 'EXCLUDED_FROM_PLAN',
        fromLocalDate: workout.localDate,
        toLocalDate: workout.localDate,
        comment: 'Административная очистка будущего расписания',
      });
      excludedCount += 1;
    }

    for (const cycleId of preview.cycleIds) {
      const cycle = await getPlanningCycle(db, cycleId);
      if (!cycle) {
        continue;
      }
      if (cycle.status === 'CURRENT' || cycle.status === 'PLANNED') {
        await updatePlanningCycle(db, {
          ...cycle,
          status: 'ADMIN_CANCELLED',
          updatedAt: now,
          comment: cycle.comment
            ? `${cycle.comment}\nОчистка будущего расписания.`
            : 'Очистка будущего расписания.',
        });
      }
    }
  });

  return { excludedCount };
}
