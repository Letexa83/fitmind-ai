import type { SQLiteDatabase } from 'expo-sqlite';

import { getProgram, updateProgram } from '@/database/repositories/programs-repository';
import { cancelActiveRestTimerForSession } from '@/database/repositories/rest-timers-repository';
import { listScheduleEvents } from '@/database/repositories/schedule-events-repository';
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
  /** Если задана и session.durationSeconds null — сохранить известную продолжительность (MANUAL). */
  durationSeconds?: number | null;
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

function shouldAdvanceFloating(status: TerminalFactStatus): boolean {
  return status === 'COMPLETED' || status === 'PARTIALLY_COMPLETED';
}

/**
 * Завершение с фактом. Продвижение floating — только здесь (не на экране итогов).
 * Идемпотентно по `sequence_advanced` и событию SEQUENCE_ADVANCED слота.
 */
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

  // MANUAL: не выводить продолжительность из времени заполнения формы.
  const durationSeconds =
    input.durationSeconds != null
      ? input.durationSeconds
      : current.source === 'MANUAL'
        ? current.durationSeconds
        : computeActiveDurationSeconds({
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

    let sequenceAdvanced = fresh.sequenceAdvanced;

    if (
      shouldAdvanceFloating(nextStatus) &&
      !sequenceAdvanced &&
      fresh.source === 'SCHEDULED' &&
      fresh.programId
    ) {
      const program = await getProgram(db, fresh.programId);
      if (program?.scheduleMode === 'floating') {
        let alreadyAdvancedOnSchedule = false;
        if (fresh.scheduledWorkoutId) {
          const events = await listScheduleEvents(db, fresh.scheduledWorkoutId);
          alreadyAdvancedOnSchedule = events.some((event) => event.eventType === 'SEQUENCE_ADVANCED');
        }
        if (!alreadyAdvancedOnSchedule) {
          if (program.sequencePosition >= 10000) {
            throw new Error('Очередь плавающего графика уже в конце.');
          }
          const nextPosition = program.sequencePosition + 1;
          await updateProgram(db, {
            ...program,
            sequencePosition: nextPosition,
            updatedAt: now,
          });
          if (fresh.scheduledWorkoutId) {
            await appendScheduleEvent(db, {
              scheduledWorkoutId: fresh.scheduledWorkoutId,
              eventType: 'SEQUENCE_ADVANCED',
              source: 'system',
              now,
              fromSequenceIndex: program.sequencePosition,
              toSequenceIndex: nextPosition,
            });
          }
        }
        sequenceAdvanced = true;
      }
    }

    updated = await updateWorkoutSession(db, {
      ...fresh,
      status: nextStatus,
      endedAt: now,
      durationSeconds,
      earlyEndReason: input.earlyEndReason ?? null,
      comments: input.comments ?? fresh.comments,
      overallDifficulty: input.overallDifficulty ?? fresh.overallDifficulty,
      sequenceAdvanced,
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
      payloadJson: JSON.stringify({
        confirmedResults: confirmed,
        sequenceAdvanced,
      }),
      comment: input.earlyEndReason ?? null,
      createdAt: now,
    });
  });

  return updated;
}

/** Необязательные оценки после завершения (итоги / позже из истории). */
export async function saveCompletedSessionFeedback(
  db: SQLiteDatabase,
  input: {
    sessionId: string;
    comments?: string | null;
    overallDifficulty?: number | null;
    now?: string;
  },
): Promise<WorkoutSession> {
  const now = input.now ?? nowIsoUtc();
  const current = await getWorkoutSession(db, input.sessionId);
  if (!current) {
    throw new Error('Тренировка не найдена.');
  }
  if (
    current.status !== 'COMPLETED' &&
    current.status !== 'PARTIALLY_COMPLETED' &&
    current.status !== 'ABANDONED'
  ) {
    throw new Error('Оценку можно сохранить только для завершённой тренировки.');
  }

  return updateWorkoutSession(db, {
    ...current,
    comments: input.comments !== undefined ? input.comments : current.comments,
    overallDifficulty:
      input.overallDifficulty !== undefined
        ? input.overallDifficulty
        : current.overallDifficulty,
    updatedAt: now,
  });
}
