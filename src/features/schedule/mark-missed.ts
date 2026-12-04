import type { SQLiteDatabase } from 'expo-sqlite';

import {
  listPlannedScheduledWorkoutsBefore,
  updateScheduledWorkout,
} from '@/database/repositories/scheduled-workouts-repository';
import { appendScheduleEvent } from '@/features/schedule/event-draft';
import { isValidLocalDate } from '@/features/schedule/local-dates';
import { selectWorkoutsToMarkMissed } from '@/features/schedule/missed-selection';
import { nowIsoUtc, toLocalDateString } from '@/utils/datetime';

/**
 * При открытии приложения переводит вчерашние и более ранние PLANNED в MISSED.
 * Отменённые строки не трогает и не создаёт заново.
 */
export async function markMissedWorkouts(
  db: SQLiteDatabase,
  options: { today?: string; now?: string } = {},
): Promise<number> {
  const today = options.today ?? toLocalDateString();
  const now = options.now ?? nowIsoUtc();
  if (!isValidLocalDate(today)) {
    throw new Error('Сегодняшняя дата задана неверно.');
  }

  const planned = await listPlannedScheduledWorkoutsBefore(db, today);
  const targets = selectWorkoutsToMarkMissed(planned, today);
  for (const workout of targets) {
    await updateScheduledWorkout(db, {
      ...workout,
      status: 'MISSED',
      updatedAt: now,
    });
    await appendScheduleEvent(db, {
      scheduledWorkoutId: workout.id,
      eventType: 'MARKED_MISSED',
      source: 'system',
      now,
      fromLocalDate: workout.localDate,
      toLocalDate: workout.localDate,
      fromStatus: 'PLANNED',
      toStatus: 'MISSED',
    });
  }

  return targets.length;
}
