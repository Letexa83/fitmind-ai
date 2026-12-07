import type { SQLiteDatabase } from 'expo-sqlite';

import { getAppDataFlag, setAppDataFlag } from '@/database/repositories/app-data-flags-repository';
import { nowIsoUtc } from '@/utils/datetime';

function flagKey(sessionId: string): string {
  return `workout_ui_active_item:${sessionId}`;
}

/** UI-предпочтение: какая карточка раскрыта. Не статус выполнения. */
export async function getActiveWorkoutItemPreference(
  db: SQLiteDatabase,
  sessionId: string,
): Promise<string | null> {
  const value = await getAppDataFlag(db, flagKey(sessionId));
  if (!value || value.trim().length === 0) {
    return null;
  }
  return value;
}

export async function setActiveWorkoutItemPreference(
  db: SQLiteDatabase,
  sessionId: string,
  workoutItemId: string,
  now = nowIsoUtc(),
): Promise<void> {
  await setAppDataFlag(db, flagKey(sessionId), workoutItemId, now);
}

/** Сбрасывает раскрытую карточку (например, после завершения последнего упражнения). */
export async function clearActiveWorkoutItemPreference(
  db: SQLiteDatabase,
  sessionId: string,
  now = nowIsoUtc(),
): Promise<void> {
  await setAppDataFlag(db, flagKey(sessionId), '', now);
}
