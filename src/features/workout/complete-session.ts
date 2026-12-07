import type { SQLiteDatabase } from 'expo-sqlite';

import { cancelActiveRestTimerForSession } from '@/database/repositories/rest-timers-repository';
import { listWorkoutItemsBySession } from '@/database/repositories/workout-items-repository';
import {
  countConfirmedResults,
  getWorkoutSession,
  updateWorkoutSession,
} from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import {
  getScheduledWorkout,
  updateScheduledWorkout,
} from '@/database/repositories/scheduled-workouts-repository';
import type { ScheduleEventType, ScheduleStatus } from '@/domain/schedule/constants';
import type { WorkoutSessionEventType } from '@/domain/workout/constants';
import {
  assertWorkoutSessionTransition,
  computeActiveDurationSeconds,
  resolveCompletionStatus,
} from '@/domain/workout/lifecycle';
import type { WorkoutSession } from '@/domain/workout/schemas';
import { appendScheduleEvent } from '@/features/schedule/event-draft';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

export type CompleteSessionInput = {
  sessionId: string;
  forcePartial?: boolean;
  abandon?: boolean;
  earlyEndReason?: string | null;
  comments?: string | null;
  overallDifficulty?: number | null;
  now?: string;
};

export type SessionCompletionSummary = {
  confirmedResults: number;
  completedItems: number;
  partialItems: number;
  remainingItems: number;
  totalItems: number;
  canCompleteFully: boolean;
  canCompletePartially: boolean;
  isEmpty: boolean;
  swimDistanceMeters: number | null;
  swimDurationSeconds: number | null;
  bikeDistanceMeters: number | null;
  bikeDurationSeconds: number | null;
  treadmillDistanceMeters: number | null;
  treadmillDurationSeconds: number | null;
  confirmedStrengthSets: number;
};

type TerminalFactStatus = 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'ABANDONED';

function mapSessionStatusToSchedule(status: TerminalFactStatus): ScheduleStatus {
  return status;
}

function mapScheduleEventType(status: TerminalFactStatus): ScheduleEventType {
  return status;
}

function mapSessionEventType(status: TerminalFactStatus): WorkoutSessionEventType {
  return status;
}

export async function completeWorkoutSession(
  db: SQLiteDatabase,
  input: CompleteSessionInput,
): Promise<WorkoutSession> {
  const now = input.now ?? nowIsoUtc();
  const current = await getWorkoutSession(db, input.sessionId);
  if (!current) {
    throw new Error('Тренировка не найдена.');
  }

  if (
    current.status === 'COMPLETED' ||
    current.status === 'PARTIALLY_COMPLETED' ||
    current.status === 'ABANDONED' ||
    current.status === 'DISCARDED'
  ) {
    throw new Error('Тренировка уже завершена или аннулирована.');
  }

  const confirmed = await countConfirmedResults(db, current.id);
  if (confirmed === 0) {
    throw new Error(
      'Нет сохранённых результатов. Добавьте упражнение и подтвердите подход либо аннулируйте запуск.',
    );
  }

  const items = await listWorkoutItemsBySession(db, current.id);
  const planned = items.filter((item) => item.addSource === 'FROM_PLAN');
  const completedPlanned = planned.filter((item) => item.status === 'COMPLETED').length;
  const partialOrSkipped = planned.filter(
    (item) =>
      item.status === 'PARTIAL' ||
      item.status === 'SKIPPED' ||
      item.status === 'NOT_STARTED' ||
      item.status === 'IN_PROGRESS',
  ).length;

  const nextStatus = resolveCompletionStatus({
    source: current.source,
    hasConfirmedResults: confirmed > 0,
    plannedItemCount: planned.length,
    completedPlannedCount: completedPlanned,
    partialOrSkippedPlannedCount: partialOrSkipped,
    forcePartial: input.forcePartial,
    abandon: input.abandon,
  });

  assertWorkoutSessionTransition(current.status, nextStatus);

  const durationSeconds = computeActiveDurationSeconds({
    startedAt: current.startedAt,
    endedAt: now,
    pauseDurationSeconds: current.pauseDurationSeconds,
  });

  let updated = current;
  await db.withTransactionAsync(async () => {
    const fresh = await getWorkoutSession(db, current.id);
    if (!fresh || fresh.status !== current.status) {
      throw new Error('Статус тренировки изменился. Обновите экран.');
    }

    updated = await updateWorkoutSession(db, {
      ...fresh,
      status: nextStatus,
      endedAt: now,
      durationSeconds,
      earlyEndReason: input.earlyEndReason ?? null,
      comments: input.comments ?? fresh.comments,
      overallDifficulty: input.overallDifficulty ?? fresh.overallDifficulty,
      updatedAt: now,
    });

    await cancelActiveRestTimerForSession(db, current.id);

    if (fresh.scheduledWorkoutId) {
      const scheduled = await getScheduledWorkout(db, fresh.scheduledWorkoutId);
      if (scheduled && scheduled.status === 'IN_PROGRESS') {
        const toStatus = mapSessionStatusToSchedule(nextStatus);
        await updateScheduledWorkout(db, {
          ...scheduled,
          status: toStatus,
          updatedAt: now,
        });
        await appendScheduleEvent(db, {
          scheduledWorkoutId: scheduled.id,
          eventType: mapScheduleEventType(nextStatus),
          source: 'user',
          now,
          fromLocalDate: scheduled.localDate,
          toLocalDate: scheduled.localDate,
          fromStatus: 'IN_PROGRESS',
          toStatus,
        });
      }
    }

    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: current.id,
      eventType: mapSessionEventType(nextStatus),
      occurredAt: now,
      payloadJson: JSON.stringify({ confirmedResults: confirmed }),
      comment: input.earlyEndReason ?? null,
      createdAt: now,
    });
  });

  return updated;
}
