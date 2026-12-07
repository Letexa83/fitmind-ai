import type { SQLiteDatabase } from 'expo-sqlite';

import type { WorkoutSession } from '@/domain/workout/schemas';
import { startScheduledSession } from '@/features/workout/start-scheduled-session';

export type OpenOrStartScheduledResult = {
  session: WorkoutSession;
  action: 'created' | 'resume' | 'view_completed';
  /** Нужно показать диалог про другую открытую сессию. */
  blockedOpenSession?: WorkoutSession;
};

/**
 * Единая точка входа UI: повторный старт не создаёт вторую сессию.
 */
export async function openOrStartScheduledWorkout(
  db: SQLiteDatabase,
  scheduledWorkoutId: string,
  options?: { confirmEarlyStart?: boolean },
): Promise<OpenOrStartScheduledResult> {
  const result = await startScheduledSession(db, {
    scheduledWorkoutId,
    confirmEarlyStart: options?.confirmEarlyStart,
  });

  if (result.kind === 'blocked_other_open') {
    return {
      session: result.openSession,
      action: 'resume',
      blockedOpenSession: result.openSession,
    };
  }

  if (result.kind === 'resume') {
    return { session: result.session, action: 'resume' };
  }
  if (result.kind === 'view_completed') {
    return { session: result.session, action: 'view_completed' };
  }
  return { session: result.session, action: 'created' };
}
