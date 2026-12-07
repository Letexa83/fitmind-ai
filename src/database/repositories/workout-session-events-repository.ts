import type { SQLiteDatabase } from 'expo-sqlite';

import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import { workoutSessionEventSchema, type WorkoutSessionEvent } from '@/domain/workout/schemas';

/**
 * Журнал событий сессии только пополняется. Обновление и удаление записей не предусмотрены.
 */
export async function appendWorkoutSessionEvent(
  db: SQLiteDatabase,
  event: WorkoutSessionEvent,
): Promise<WorkoutSessionEvent> {
  const parsed = workoutSessionEventSchema.parse(event);
  const session = await getWorkoutSession(db, parsed.workoutSessionId);
  if (!session) {
    throw new Error('Тренировочная сессия для события не найдена.');
  }

  try {
    await db.runAsync(
      `INSERT INTO workout_session_events (
        id, workout_session_id, event_type, occurred_at, payload_json, comment, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      parsed.id,
      parsed.workoutSessionId,
      parsed.eventType,
      parsed.occurredAt,
      parsed.payloadJson,
      parsed.comment,
      parsed.createdAt,
    );
  } catch (error) {
    rethrowConstraint(error, 'Не удалось записать событие тренировки.');
  }

  return parsed;
}