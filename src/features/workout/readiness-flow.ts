import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getAppDataFlag,
  setAppDataFlag,
} from '@/database/repositories/app-data-flags-repository';
import {
  getReadinessLog,
  upsertReadinessLog,
} from '@/database/repositories/readiness-logs-repository';
import { getAppSettings } from '@/database/repositories/settings-repository';
import {
  emptyReadinessDraft,
  readinessDraftFromLog,
  readinessPostHandledFlagKey,
  readinessPreHandledFlagKey,
  type ReadinessDraft,
  type ReadinessLog,
  type ReadinessPhase,
} from '@/domain/workout/readiness';
import { nowIsoUtc } from '@/utils/datetime';

export async function isReadinessPhaseHandled(
  db: SQLiteDatabase,
  sessionId: string,
  phase: ReadinessPhase,
): Promise<boolean> {
  const key =
    phase === 'PRE'
      ? readinessPreHandledFlagKey(sessionId)
      : readinessPostHandledFlagKey(sessionId);
  const flag = await getAppDataFlag(db, key);
  if (flag === '1') {
    return true;
  }
  const existing = await getReadinessLog(db, sessionId, phase);
  return existing != null;
}

export async function markReadinessPhaseHandled(
  db: SQLiteDatabase,
  sessionId: string,
  phase: ReadinessPhase,
  now = nowIsoUtc(),
): Promise<void> {
  const key =
    phase === 'PRE'
      ? readinessPreHandledFlagKey(sessionId)
      : readinessPostHandledFlagKey(sessionId);
  await setAppDataFlag(db, key, '1', now);
}

export async function shouldOfferReadiness(
  db: SQLiteDatabase,
  sessionId: string,
  phase: ReadinessPhase,
): Promise<boolean> {
  const settings = await getAppSettings(db);
  const enabled =
    phase === 'PRE'
      ? settings.readinessSurveyPreEnabled
      : settings.readinessSurveyPostEnabled;
  if (!enabled) {
    return false;
  }
  return !(await isReadinessPhaseHandled(db, sessionId, phase));
}

export async function loadReadinessDraft(
  db: SQLiteDatabase,
  sessionId: string,
  phase: ReadinessPhase,
): Promise<{ draft: ReadinessDraft; existing: ReadinessLog | null }> {
  const existing = await getReadinessLog(db, sessionId, phase);
  return { draft: readinessDraftFromLog(existing), existing };
}

export async function saveReadinessAnswers(
  db: SQLiteDatabase,
  input: {
    sessionId: string;
    phase: ReadinessPhase;
    draft: ReadinessDraft;
    now?: string;
  },
): Promise<ReadinessLog> {
  const saved = await upsertReadinessLog(db, input);
  await markReadinessPhaseHandled(db, input.sessionId, input.phase, input.now);
  return saved;
}

export async function skipReadinessPhase(
  db: SQLiteDatabase,
  sessionId: string,
  phase: ReadinessPhase,
  now = nowIsoUtc(),
): Promise<void> {
  await markReadinessPhaseHandled(db, sessionId, phase, now);
}

export { emptyReadinessDraft };
