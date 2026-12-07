import type { SQLiteDatabase } from 'expo-sqlite';

import {
  findOpenWorkoutSession,
  getWorkoutSession,
  insertWorkoutSession,
} from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import type { WorkoutSession } from '@/domain/workout/schemas';
import { buildEmptyFreePlanSnapshot } from '@/features/workout/build-plan-snapshot';
import { createId } from '@/utils/id';
import { nowIsoUtc, toLocalDateString } from '@/utils/datetime';

export type StartFreeSessionResult =
  | { kind: 'created'; session: WorkoutSession }
  | { kind: 'blocked_other_open'; openSession: WorkoutSession };

export async function startFreeSession(
  db: SQLiteDatabase,
  input?: { title?: string; now?: string; today?: string },
): Promise<StartFreeSessionResult> {
  const now = input?.now ?? nowIsoUtc();
  const today = input?.today ?? toLocalDateString();
  const open = await findOpenWorkoutSession(db);
  if (open) {
    return { kind: 'blocked_other_open', openSession: open };
  }

  const snapshot = buildEmptyFreePlanSnapshot(now);
  const session: WorkoutSession = {
    id: createId(),
    scheduledWorkoutId: null,
    programId: null,
    programVersionId: null,
    planningCycleId: null,
    workoutTemplateId: null,
    logicalTemplateId: null,
    title: (input?.title?.trim() || 'Свободная тренировка').slice(0, 200),
    source: 'FREE',
    status: 'IN_PROGRESS',
    planSnapshot: snapshot,
    localDate: today,
    timezone: 'local',
    startedAt: now,
    endedAt: null,
    durationSeconds: null,
    pauseDurationSeconds: null,
    overallDifficulty: null,
    comments: null,
    earlyEndReason: null,
    sequenceAdvanced: false,
    createdAt: now,
    updatedAt: now,
  };

  await db.withTransactionAsync(async () => {
    const againOpen = await findOpenWorkoutSession(db);
    if (againOpen) {
      throw new Error('Уже есть незавершённая тренировка.');
    }
    await insertWorkoutSession(db, session);
    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: session.id,
      eventType: 'STARTED',
      occurredAt: now,
      payloadJson: JSON.stringify({ source: 'FREE' }),
      comment: null,
      createdAt: now,
    });
  });

  const created = await getWorkoutSession(db, session.id);
  if (!created) {
    throw new Error('Не удалось сохранить свободную тренировку.');
  }
  return { kind: 'created', session: created };
}
