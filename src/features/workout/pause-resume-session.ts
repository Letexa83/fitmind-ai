import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getWorkoutSession,
  updateWorkoutSession,
} from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import { assertWorkoutSessionTransition } from '@/domain/workout/lifecycle';
import type { WorkoutSession } from '@/domain/workout/schemas';
import { pauseRestTimer } from '@/features/workout/rest-timer';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

export async function pauseWorkoutSession(
  db: SQLiteDatabase,
  sessionId: string,
  now = nowIsoUtc(),
): Promise<WorkoutSession> {
  const current = await getWorkoutSession(db, sessionId);
  if (!current) {
    throw new Error('Тренировка не найдена.');
  }
  assertWorkoutSessionTransition(current.status, 'PAUSED');

  let updated = current;
  await db.withTransactionAsync(async () => {
    updated = await updateWorkoutSession(db, {
      ...current,
      status: 'PAUSED',
      updatedAt: now,
    });
    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: sessionId,
      eventType: 'PAUSED',
      occurredAt: now,
      payloadJson: null,
      comment: null,
      createdAt: now,
    });
  });
  // Пауза тренировки приостанавливает таймер отдыха (не сбрасывает).
  await pauseRestTimer(db, sessionId, now);
  return updated;
}

export async function resumeWorkoutSession(
  db: SQLiteDatabase,
  sessionId: string,
  now = nowIsoUtc(),
): Promise<WorkoutSession> {
  const current = await getWorkoutSession(db, sessionId);
  if (!current) {
    throw new Error('Тренировка не найдена.');
  }
  assertWorkoutSessionTransition(current.status, 'IN_PROGRESS');

  let updated = current;
  await db.withTransactionAsync(async () => {
    updated = await updateWorkoutSession(db, {
      ...current,
      status: 'IN_PROGRESS',
      updatedAt: now,
    });
    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: sessionId,
      eventType: 'RESUMED',
      occurredAt: now,
      payloadJson: null,
      comment: null,
      createdAt: now,
    });
  });
  return updated;
}
