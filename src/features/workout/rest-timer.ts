import type { SQLiteDatabase } from 'expo-sqlite';

import {
  cancelActiveRestTimerForSession,
  getActiveRestTimerForSession,
  upsertRestTimer,
} from '@/database/repositories/rest-timers-repository';
import { getAppSettings } from '@/database/repositories/settings-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import type { RestTimer } from '@/domain/workout/schemas';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

export type RestTimerView = {
  timer: RestTimer;
  remainingMs: number;
  isExpired: boolean;
};

function parseIsoMs(iso: string | null): number | null {
  if (!iso) {
    return null;
  }
  const value = Date.parse(iso);
  return Number.isFinite(value) ? value : null;
}

export function computeRestRemainingMs(
  timer: RestTimer,
  nowMs: number,
): { remainingMs: number; isExpired: boolean } {
  if (timer.status === 'PAUSED') {
    const remaining = Math.max(0, timer.remainingMsWhenPaused ?? 0);
    return { remainingMs: remaining, isExpired: remaining <= 0 };
  }
  if (timer.status === 'RUNNING') {
    const endsAt = parseIsoMs(timer.endsAt);
    if (endsAt === null) {
      return { remainingMs: 0, isExpired: true };
    }
    const remaining = Math.max(0, endsAt - nowMs);
    return { remainingMs: remaining, isExpired: remaining <= 0 };
  }
  if (timer.status === 'COMPLETED') {
    return { remainingMs: 0, isExpired: true };
  }
  return { remainingMs: 0, isExpired: false };
}

export async function getRestTimerViewForSession(
  db: SQLiteDatabase,
  sessionId: string,
  nowMs = Date.now(),
): Promise<RestTimerView | null> {
  const active = await getActiveRestTimerForSession(db, sessionId);
  if (!active) {
    return null;
  }
  const { remainingMs, isExpired } = computeRestRemainingMs(active, nowMs);
  if (isExpired && active.status === 'RUNNING') {
    const completed = await upsertRestTimer(db, {
      ...active,
      status: 'COMPLETED',
      remainingMsWhenPaused: 0,
      updatedAt: new Date(nowMs).toISOString(),
    });
    return { timer: completed, remainingMs: 0, isExpired: true };
  }
  return { timer: active, remainingMs, isExpired };
}

export async function startRestTimer(
  db: SQLiteDatabase,
  input: {
    sessionId: string;
    durationMs: number;
    strengthSetId?: string | null;
    now?: string;
  },
): Promise<RestTimer> {
  const now = input.now ?? nowIsoUtc();
  const nowMs = Date.parse(now);
  const session = await getWorkoutSession(db, input.sessionId);
  if (!session || (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED')) {
    throw new Error('Таймер отдыха доступен только в незавершённой тренировке.');
  }
  if (input.durationMs < 1000) {
    throw new Error('Слишком короткая продолжительность отдыха.');
  }

  await cancelActiveRestTimerForSession(db, input.sessionId);

  const timer: RestTimer = {
    id: createId(),
    workoutSessionId: input.sessionId,
    strengthSetId: input.strengthSetId ?? null,
    status: 'RUNNING',
    startedAt: now,
    endsAt: new Date(nowMs + input.durationMs).toISOString(),
    remainingMsWhenPaused: null,
    durationMs: input.durationMs,
    updatedAt: now,
  };

  await db.withTransactionAsync(async () => {
    await upsertRestTimer(db, timer);
    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: input.sessionId,
      eventType: 'REST_TIMER_STARTED',
      occurredAt: now,
      payloadJson: JSON.stringify({
        restTimerId: timer.id,
        durationMs: input.durationMs,
        strengthSetId: input.strengthSetId ?? null,
      }),
      comment: null,
      createdAt: now,
    });
  });

  return timer;
}

export async function pauseRestTimer(
  db: SQLiteDatabase,
  sessionId: string,
  now = nowIsoUtc(),
): Promise<RestTimer | null> {
  const view = await getRestTimerViewForSession(db, sessionId, Date.parse(now));
  if (!view || view.timer.status !== 'RUNNING') {
    return view?.timer ?? null;
  }
  return upsertRestTimer(db, {
    ...view.timer,
    status: 'PAUSED',
    remainingMsWhenPaused: view.remainingMs,
    endsAt: null,
    updatedAt: now,
  });
}

export async function resumeRestTimer(
  db: SQLiteDatabase,
  sessionId: string,
  now = nowIsoUtc(),
): Promise<RestTimer | null> {
  const active = await getActiveRestTimerForSession(db, sessionId);
  if (!active || active.status !== 'PAUSED') {
    return active;
  }
  const remaining = Math.max(0, active.remainingMsWhenPaused ?? 0);
  if (remaining <= 0) {
    return upsertRestTimer(db, {
      ...active,
      status: 'COMPLETED',
      remainingMsWhenPaused: 0,
      updatedAt: now,
    });
  }
  const nowMs = Date.parse(now);
  return upsertRestTimer(db, {
    ...active,
    status: 'RUNNING',
    startedAt: now,
    endsAt: new Date(nowMs + remaining).toISOString(),
    remainingMsWhenPaused: null,
    updatedAt: now,
  });
}

export async function adjustRestTimer(
  db: SQLiteDatabase,
  input: { sessionId: string; deltaMs: number; now?: string },
): Promise<RestTimer | null> {
  const now = input.now ?? nowIsoUtc();
  const nowMs = Date.parse(now);
  const view = await getRestTimerViewForSession(db, input.sessionId, nowMs);
  if (!view) {
    return null;
  }
  const nextRemaining = Math.max(0, view.remainingMs + input.deltaMs);
  if (view.timer.status === 'PAUSED') {
    return upsertRestTimer(db, {
      ...view.timer,
      remainingMsWhenPaused: nextRemaining,
      durationMs: Math.max(view.timer.durationMs, nextRemaining),
      updatedAt: now,
    });
  }
  if (view.timer.status === 'RUNNING') {
    if (nextRemaining <= 0) {
      return upsertRestTimer(db, {
        ...view.timer,
        status: 'COMPLETED',
        remainingMsWhenPaused: 0,
        endsAt: now,
        updatedAt: now,
      });
    }
    return upsertRestTimer(db, {
      ...view.timer,
      endsAt: new Date(nowMs + nextRemaining).toISOString(),
      durationMs: Math.max(view.timer.durationMs, nextRemaining),
      updatedAt: now,
    });
  }
  return view.timer;
}

export async function skipRestTimer(
  db: SQLiteDatabase,
  sessionId: string,
  now = nowIsoUtc(),
): Promise<RestTimer | null> {
  const active = await getActiveRestTimerForSession(db, sessionId);
  if (!active) {
    return null;
  }
  const completed = await upsertRestTimer(db, {
    ...active,
    status: 'COMPLETED',
    remainingMsWhenPaused: 0,
    endsAt: now,
    updatedAt: now,
  });
  await appendWorkoutSessionEvent(db, {
    id: createId(),
    workoutSessionId: sessionId,
    eventType: 'REST_TIMER_STOPPED',
    occurredAt: now,
    payloadJson: JSON.stringify({ restTimerId: active.id, reason: 'SKIPPED' }),
    comment: null,
    createdAt: now,
  });
  return completed;
}

export async function resolveDefaultRestDurationMs(
  db: SQLiteDatabase,
  preferredSeconds: number | null | undefined,
  options?: { setType?: 'WORKING' | 'WARMUP' },
): Promise<number> {
  if (preferredSeconds !== null && preferredSeconds !== undefined && preferredSeconds > 0) {
    return preferredSeconds * 1000;
  }
  const settings = await getAppSettings(db);
  const fallback =
    options?.setType === 'WARMUP'
      ? settings.defaultWarmupRestSeconds
      : settings.defaultRestSeconds;
  return Math.max(15, fallback) * 1000;
}
