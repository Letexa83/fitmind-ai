import type { SQLiteDatabase } from 'expo-sqlite';

import {
  findOpenWorkoutSession,
  getWorkoutSession,
  insertWorkoutSession,
} from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import type { WorkoutSession } from '@/domain/workout/schemas';
import { buildEmptyFreePlanSnapshot } from '@/features/workout/build-plan-snapshot';
import { discardWorkoutSession } from '@/features/workout/discard-session';
import { isValidLocalDate } from '@/features/schedule/local-dates';
import { createId } from '@/utils/id';
import { nowIsoUtc, toLocalDateString } from '@/utils/datetime';

export type StartManualSessionInput = {
  localDate: string;
  title?: string;
  /** Известная продолжительность; null = неизвестна (не вычислять по форме). */
  durationSeconds?: number | null;
  locationName?: string | null;
  comments?: string | null;
  now?: string;
  today?: string;
};

export type StartManualSessionResult =
  | { kind: 'created'; session: WorkoutSession }
  | { kind: 'blocked_other_open'; openSession: WorkoutSession };

/**
 * Черновик MANUAL через open_guard (как FREE), источник остаётся MANUAL.
 * started_at/ended_at — технические метки внесения; фактическая дата — local_date.
 * Календарные события не создаются.
 */
export async function startManualSession(
  db: SQLiteDatabase,
  input: StartManualSessionInput,
): Promise<StartManualSessionResult> {
  const now = input.now ?? nowIsoUtc();
  const today = input.today ?? toLocalDateString();
  if (!isValidLocalDate(input.localDate)) {
    throw new Error('Укажите корректную дату тренировки.');
  }
  if (input.localDate >= today) {
    throw new Error('Задним числом можно внести только дату раньше сегодняшней.');
  }
  if (
    input.durationSeconds != null &&
    (!Number.isInteger(input.durationSeconds) || input.durationSeconds < 0)
  ) {
    throw new Error('Продолжительность должна быть целым числом секунд или пустой.');
  }

  const open = await findOpenWorkoutSession(db);
  if (open) {
    return { kind: 'blocked_other_open', openSession: open };
  }

  const location = input.locationName?.trim() || null;
  const baseComment = input.comments?.trim() || null;
  const comments =
    location && baseComment
      ? `Место: ${location}\n${baseComment}`
      : location
        ? `Место: ${location}`
        : baseComment;

  const snapshot = buildEmptyFreePlanSnapshot(now);
  const session: WorkoutSession = {
    id: createId(),
    scheduledWorkoutId: null,
    programId: null,
    programVersionId: null,
    planningCycleId: null,
    workoutTemplateId: null,
    logicalTemplateId: null,
    title: (input.title?.trim() || 'Тренировка задним числом').slice(0, 200),
    source: 'MANUAL',
    status: 'IN_PROGRESS',
    planSnapshot: snapshot,
    localDate: input.localDate,
    timezone: 'local',
    // Техническое время внесения — не выдавать за фактический старт.
    startedAt: now,
    endedAt: null,
    durationSeconds: input.durationSeconds ?? null,
    pauseDurationSeconds: null,
    overallDifficulty: null,
    comments,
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
      payloadJson: JSON.stringify({
        source: 'MANUAL',
        localDate: input.localDate,
        durationKnown: input.durationSeconds != null,
        technicalStartedAt: now,
      }),
      comment: null,
      createdAt: now,
    });
  });

  const created = await getWorkoutSession(db, session.id);
  if (!created) {
    throw new Error('Не удалось сохранить тренировку задним числом.');
  }
  return { kind: 'created', session: created };
}

/** Отмена незавершённого MANUAL-черновика без фиктивной завершённой сессии. */
export async function cancelManualDraftSession(
  db: SQLiteDatabase,
  sessionId: string,
): Promise<void> {
  const session = await getWorkoutSession(db, sessionId);
  if (!session) {
    return;
  }
  if (session.source !== 'MANUAL') {
    throw new Error('Отмена черновика доступна только для внесения задним числом.');
  }
  if (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED') {
    throw new Error('Завершённую запись отменить как черновик нельзя.');
  }
  await discardWorkoutSession(db, sessionId);
}
