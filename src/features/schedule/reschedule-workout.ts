import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getScheduledWorkout,
  updateScheduledWorkout,
} from '@/database/repositories/scheduled-workouts-repository';
import type { ScheduledWorkout } from '@/domain/schedule/schemas';
import {
  appendScheduleEvent,
  type ScheduleReasonChoice,
} from '@/features/schedule/event-draft';
import { isValidLocalDate } from '@/features/schedule/local-dates';
import { nextRescheduleState } from '@/features/schedule/reschedule-state';
import { assertScheduledWorkoutMutable } from '@/features/workout/protect-history';
import { nowIsoUtc } from '@/utils/datetime';

export type RescheduleWorkoutInput = {
  scheduledWorkoutId: string;
  localDate: string;
  reasons?: readonly ScheduleReasonChoice[];
  comment?: string | null;
  now?: string;
};

export async function rescheduleWorkout(
  db: SQLiteDatabase,
  input: RescheduleWorkoutInput,
): Promise<ScheduledWorkout> {
  if (!isValidLocalDate(input.localDate)) {
    throw new Error('Новая дата должна быть корректной календарной датой.');
  }

  const current = await getScheduledWorkout(db, input.scheduledWorkoutId);
  if (!current) {
    throw new Error('Запланированная тренировка не найдена.');
  }
  if (current.status !== 'PLANNED') {
    throw new Error('Переносить можно только запланированную тренировку.');
  }
  await assertScheduledWorkoutMutable(db, current.id, 'перенос');
  if (current.localDate === input.localDate) {
    throw new Error('Дата не изменилась.');
  }

  const now = input.now ?? nowIsoUtc();
  const next = nextRescheduleState(current, input.localDate);
  let updated: ScheduledWorkout = current;

  await db.withTransactionAsync(async () => {
    updated = await updateScheduledWorkout(db, {
      ...current,
      localDate: next.localDate,
      originalLocalDate: next.originalLocalDate,
      isRescheduled: next.isRescheduled,
      updatedAt: now,
    });

    await appendScheduleEvent(db, {
      scheduledWorkoutId: updated.id,
      eventType: 'RESCHEDULED',
      source: 'user',
      now,
      fromLocalDate: current.localDate,
      toLocalDate: updated.localDate,
      fromStatus: current.status,
      toStatus: updated.status,
      reasons: input.reasons,
      comment: input.comment,
    });
  });

  return updated;
}
