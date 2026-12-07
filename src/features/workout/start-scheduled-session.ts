import type { SQLiteDatabase } from 'expo-sqlite';

import {
  findActiveSessionByScheduledWorkoutId,
  findOpenWorkoutSession,
  getWorkoutSession,
  insertWorkoutSession,
} from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import {
  getScheduledWorkout,
  updateScheduledWorkout,
} from '@/database/repositories/scheduled-workouts-repository';
import type { WorkoutSession } from '@/domain/workout/schemas';
import { appendScheduleEvent } from '@/features/schedule/event-draft';
import { buildPlanSnapshotForScheduledWorkout } from '@/features/workout/build-plan-snapshot';
import { createSessionItemsFromSnapshot } from '@/features/workout/create-session-items';
import { createId } from '@/utils/id';
import { nowIsoUtc, toLocalDateString } from '@/utils/datetime';

export type StartScheduledSessionResult =
  | { kind: 'created'; session: WorkoutSession }
  | { kind: 'resume'; session: WorkoutSession }
  | { kind: 'view_completed'; session: WorkoutSession }
  | { kind: 'blocked_other_open'; openSession: WorkoutSession };

export type StartScheduledSessionInput = {
  scheduledWorkoutId: string;
  /** Подтверждение запуска раньше календарной даты. */
  confirmEarlyStart?: boolean;
  now?: string;
  today?: string;
};

export async function startScheduledSession(
  db: SQLiteDatabase,
  input: StartScheduledSessionInput,
): Promise<StartScheduledSessionResult> {
  const now = input.now ?? nowIsoUtc();
  const today = input.today ?? toLocalDateString();

  const scheduled = await getScheduledWorkout(db, input.scheduledWorkoutId);
  if (!scheduled) {
    throw new Error('Календарное событие не найдено.');
  }

  const existing = await findActiveSessionByScheduledWorkoutId(db, scheduled.id);
  if (existing) {
    if (existing.status === 'IN_PROGRESS' || existing.status === 'PAUSED') {
      return { kind: 'resume', session: existing };
    }
    return { kind: 'view_completed', session: existing };
  }

  if (scheduled.status !== 'PLANNED' && scheduled.status !== 'MISSED') {
    throw new Error('Начать можно только запланированную или пропущенную тренировку.');
  }

  const open = await findOpenWorkoutSession(db);
  if (open) {
    return { kind: 'blocked_other_open', openSession: open };
  }

  if (scheduled.localDate > today && input.confirmEarlyStart !== true) {
    throw new Error(
      `Тренировка запланирована на ${scheduled.localDate}. Подтвердите ранний старт.`,
    );
  }

  const snapshot = await buildPlanSnapshotForScheduledWorkout(db, scheduled.id, now);
  const sessionId = createId();
  const session: WorkoutSession = {
    id: sessionId,
    scheduledWorkoutId: scheduled.id,
    programId: scheduled.programId,
    programVersionId: scheduled.programVersionId,
    planningCycleId: scheduled.planningCycleId,
    workoutTemplateId: scheduled.templateId,
    logicalTemplateId: scheduled.logicalTemplateId,
    title: snapshot.templateName ?? 'Тренировка',
    source: 'SCHEDULED',
    status: 'IN_PROGRESS',
    planSnapshot: snapshot,
    localDate: today,
    timezone: scheduled.timezone || 'local',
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
    const againLinked = await findActiveSessionByScheduledWorkoutId(db, scheduled.id);
    if (againLinked) {
      throw new Error('Для этого календарного события тренировка уже создана.');
    }

    await insertWorkoutSession(db, session);
    await createSessionItemsFromSnapshot(db, {
      sessionId: session.id,
      snapshot,
      now,
    });

    await updateScheduledWorkout(db, {
      ...scheduled,
      status: 'IN_PROGRESS',
      updatedAt: now,
    });

    await appendScheduleEvent(db, {
      scheduledWorkoutId: scheduled.id,
      eventType: 'STARTED',
      source: 'user',
      now,
      fromLocalDate: scheduled.localDate,
      toLocalDate: scheduled.localDate,
      fromStatus: scheduled.status,
      toStatus: 'IN_PROGRESS',
    });

    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: session.id,
      eventType: 'STARTED',
      occurredAt: now,
      payloadJson: JSON.stringify({ scheduledWorkoutId: scheduled.id }),
      comment: null,
      createdAt: now,
    });
  });

  const created = await getWorkoutSession(db, session.id);
  if (!created) {
    throw new Error('Не удалось сохранить тренировочную сессию.');
  }
  return { kind: 'created', session: created };
}
