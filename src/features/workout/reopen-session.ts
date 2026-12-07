import type { SQLiteDatabase } from 'expo-sqlite';

import {
  findOpenWorkoutSession,
  getWorkoutSession,
  updateWorkoutSession,
} from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import {
  getScheduledWorkout,
  updateScheduledWorkout,
} from '@/database/repositories/scheduled-workouts-repository';
import {
  assertCanReopenWorkoutSession,
  assertWorkoutSessionTransition,
  computeReopenInactiveSeconds,
} from '@/domain/workout/lifecycle';
import type { WorkoutSession } from '@/domain/workout/schemas';
import { appendScheduleEvent } from '@/features/schedule/event-draft';
import { createId } from '@/utils/id';
import { nowIsoUtc, toLocalDateString } from '@/utils/datetime';

export type ReopenSessionResult =
  | { kind: 'reopened'; session: WorkoutSession }
  | { kind: 'blocked_other_open'; openSession: WorkoutSession };

/**
 * Явное возобновление сегодняшней завершённой сессии.
 * Сохраняет id, items, sets, snapshot, startedAt; простой период уходит в pause_duration_seconds.
 */
export async function reopenWorkoutSession(
  db: SQLiteDatabase,
  sessionId: string,
  input?: { now?: string; today?: string },
): Promise<ReopenSessionResult> {
  const now = input?.now ?? nowIsoUtc();
  const today = input?.today ?? toLocalDateString();
  const current = await getWorkoutSession(db, sessionId);
  if (!current) {
    throw new Error('Тренировка не найдена.');
  }

  const open = await findOpenWorkoutSession(db);
  if (open && open.id !== current.id) {
    return { kind: 'blocked_other_open', openSession: open };
  }

  assertCanReopenWorkoutSession({
    status: current.status,
    localDate: current.localDate,
    today,
    hasOtherOpenSession: false,
  });
  assertWorkoutSessionTransition(current.status, 'IN_PROGRESS');

  if (!current.endedAt) {
    throw new Error('Нельзя возобновить сессию без зафиксированного окончания.');
  }

  const previousStatus = current.status;
  const inactiveSeconds = computeReopenInactiveSeconds(current.endedAt, now);
  const pauseDurationSeconds = (current.pauseDurationSeconds ?? 0) + inactiveSeconds;

  let updated = current;
  await db.withTransactionAsync(async () => {
    const againOpen = await findOpenWorkoutSession(db);
    if (againOpen && againOpen.id !== current.id) {
      throw new Error('Сначала завершите или продолжите другую незавершённую тренировку.');
    }
    const fresh = await getWorkoutSession(db, current.id);
    if (!fresh || fresh.status !== previousStatus) {
      throw new Error('Статус тренировки изменился. Обновите экран.');
    }

    updated = await updateWorkoutSession(db, {
      ...fresh,
      status: 'IN_PROGRESS',
      endedAt: null,
      pauseDurationSeconds,
      // durationSeconds оставляем как накопленный активный итог до прошлого завершения
      updatedAt: now,
    });

    if (fresh.scheduledWorkoutId) {
      const scheduled = await getScheduledWorkout(db, fresh.scheduledWorkoutId);
      if (scheduled) {
        await updateScheduledWorkout(db, {
          ...scheduled,
          status: 'IN_PROGRESS',
          updatedAt: now,
        });
        await appendScheduleEvent(db, {
          scheduledWorkoutId: scheduled.id,
          eventType: 'REOPENED',
          source: 'user',
          now,
          fromLocalDate: scheduled.localDate,
          toLocalDate: scheduled.localDate,
          fromStatus: previousStatus === 'COMPLETED' ||
            previousStatus === 'PARTIALLY_COMPLETED' ||
            previousStatus === 'ABANDONED'
            ? previousStatus
            : scheduled.status,
          toStatus: 'IN_PROGRESS',
          comment: 'Тренировка возобновлена пользователем',
        });
      }
    }

    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: current.id,
      eventType: 'REOPENED',
      occurredAt: now,
      payloadJson: JSON.stringify({
        previousStatus,
        previousEndedAt: current.endedAt,
        inactiveSeconds,
        pauseDurationSeconds,
        previousDurationSeconds: current.durationSeconds,
        sequenceAdvanced: current.sequenceAdvanced,
      }),
      comment: null,
      createdAt: now,
    });
  });

  return { kind: 'reopened', session: updated };
}
