import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getScheduledWorkout,
  updateScheduledWorkout,
} from '@/database/repositories/scheduled-workouts-repository';
import type { ScheduledWorkout } from '@/domain/schedule/schemas';
import { appendScheduleEvent } from '@/features/schedule/event-draft';
import { isValidLocalDate } from '@/features/schedule/local-dates';
import { nowIsoUtc } from '@/utils/datetime';

export async function restoreWorkout(
  db: SQLiteDatabase,
  scheduledWorkoutId: string,
  options: { now?: string; localDate?: string } = {},
): Promise<ScheduledWorkout> {
  const current = await getScheduledWorkout(db, scheduledWorkoutId);
  if (!current) {
    throw new Error('Запланированная тренировка не найдена.');
  }
  if (current.status !== 'CANCELLED') {
    throw new Error('Вернуть в план можно только отменённую тренировку.');
  }

  const targetDate = options.localDate ?? current.localDate;
  if (!isValidLocalDate(targetDate)) {
    throw new Error('Дата восстановления должна быть корректной календарной датой.');
  }

  const now = options.now ?? nowIsoUtc();
  const dateChanged = targetDate !== current.localDate;
  let updated: ScheduledWorkout = current;

  await db.withTransactionAsync(async () => {
    updated = await updateScheduledWorkout(db, {
      ...current,
      status: 'PLANNED',
      localDate: targetDate,
      isRescheduled: current.isRescheduled || dateChanged,
      updatedAt: now,
    });

    await appendScheduleEvent(db, {
      scheduledWorkoutId: updated.id,
      eventType: 'RESTORED',
      source: 'user',
      now,
      fromLocalDate: current.localDate,
      toLocalDate: targetDate,
      fromStatus: 'CANCELLED',
      toStatus: 'PLANNED',
    });
  });

  return updated;
}
