import type { SQLiteDatabase } from 'expo-sqlite';

import { cancelActiveRestTimerForSession } from '@/database/repositories/rest-timers-repository';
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
import type { ScheduleStatus } from '@/domain/schedule/constants';
import { assertWorkoutSessionTransition } from '@/domain/workout/lifecycle';
import type { WorkoutSession } from '@/domain/workout/schemas';
import { appendScheduleEvent } from '@/features/schedule/event-draft';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

/**
 * Аннулирование ошибочного запуска без фактических результатов.
 * Календарный слот возвращается к PLANNED или MISSED по дате слота.
 */
export async function discardWorkoutSession(
  db: SQLiteDatabase,
  sessionId: string,
  now = nowIsoUtc(),
): Promise<WorkoutSession> {
  const current = await getWorkoutSession(db, sessionId);
  if (!current) {
    throw new Error('Тренировка не найдена.');
  }
  assertWorkoutSessionTransition(current.status, 'DISCARDED');

  const confirmed = await countConfirmedResults(db, sessionId);
  if (confirmed > 0) {
    throw new Error('Есть сохранённые результаты. Используйте прерывание или частичное завершение.');
  }

  let updated = current;
  await db.withTransactionAsync(async () => {
    updated = await updateWorkoutSession(db, {
      ...current,
      status: 'DISCARDED',
      endedAt: now,
      updatedAt: now,
    });

    await cancelActiveRestTimerForSession(db, sessionId);

    if (current.scheduledWorkoutId) {
      const scheduled = await getScheduledWorkout(db, current.scheduledWorkoutId);
      if (scheduled && scheduled.status === 'IN_PROGRESS') {
        const toStatus: ScheduleStatus =
          scheduled.localDate < current.localDate ? 'MISSED' : 'PLANNED';
        await updateScheduledWorkout(db, {
          ...scheduled,
          status: toStatus,
          updatedAt: now,
        });
        await appendScheduleEvent(db, {
          scheduledWorkoutId: scheduled.id,
          eventType: 'DISCARDED_START',
          source: 'user',
          now,
          fromLocalDate: scheduled.localDate,
          toLocalDate: scheduled.localDate,
          fromStatus: 'IN_PROGRESS',
          toStatus,
          comment: 'Ошибочный запуск аннулирован',
        });
      }
    }

    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: sessionId,
      eventType: 'DISCARDED',
      occurredAt: now,
      payloadJson: null,
      comment: null,
      createdAt: now,
    });
  });

  return updated;
}
