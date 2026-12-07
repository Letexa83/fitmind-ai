import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getCardioSessionByWorkoutItem,
  insertCardioSession,
} from '@/database/repositories/cardio-sessions-repository';
import { isCardioLoadKind, type CardioLoadKind } from '@/domain/exercises/constants';
import type { CardioSession, WorkoutItem } from '@/domain/workout/schemas';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

/** Черновик actual JSON для PLANNED (не факт). */
export function emptyPlannedCardioActualJson(loadKind: CardioLoadKind): string {
  if (loadKind === 'swimming') {
    return JSON.stringify({
      kind: 'swimming',
      poolLengthMeters: 25,
      distanceInputMode: 'meters',
      poolLengths: null,
      distanceMeters: null,
      durationSeconds: null,
      activeDurationSeconds: null,
      stroke: null,
      intensity: null,
      avgHeartRate: null,
      maxHeartRate: null,
      stopCount: null,
      comment: null,
    });
  }
  if (loadKind === 'treadmill') {
    return JSON.stringify({
      kind: 'treadmill',
      distanceMeters: null,
      durationSeconds: null,
      mode: null,
      inclinePercent: null,
      intensity: null,
      avgHeartRate: null,
      maxHeartRate: null,
      caloriesFromMachine: null,
      comment: null,
    });
  }
  return JSON.stringify({
    kind: 'bike',
    distanceMeters: null,
    durationSeconds: null,
    resistanceLevel: null,
    intensity: null,
    avgHeartRate: null,
    maxHeartRate: null,
    powerWatts: null,
    cadenceRpm: null,
    comment: null,
  });
}

/**
 * Создаёт PLANNED cardio_session для workout_item.
 * Вызывать в той же транзакции, что и insertWorkoutItem.
 */
export async function createPlannedCardioSessionForItem(
  db: SQLiteDatabase,
  input: {
    item: WorkoutItem;
    now: string;
  },
): Promise<CardioSession> {
  if (!isCardioLoadKind(input.item.loadKind)) {
    throw new Error('Кардиосессия создаётся только для плавания, вело или беговой дорожки.');
  }
  return insertCardioSession(db, {
    id: createId(),
    workoutItemId: input.item.id,
    loadKind: input.item.loadKind,
    planParamsJson: input.item.planParamsJson,
    actualParamsJson: emptyPlannedCardioActualJson(input.item.loadKind),
    totalsSource: 'AGGREGATE',
    status: 'PLANNED',
    performedAt: null,
    comment: null,
    createdAt: input.now,
    updatedAt: input.now,
  });
}

/**
 * Гарантирует наличие cardio_session для кардио workout_item.
 * Нужно для сессий, начатых до появления кардио-таблиц/вида нагрузки.
 * Идемпотентно: существующую запись не дублирует.
 */
export async function ensurePlannedCardioSessionForItem(
  db: SQLiteDatabase,
  item: WorkoutItem,
  now: string = nowIsoUtc(),
): Promise<CardioSession | null> {
  if (!isCardioLoadKind(item.loadKind)) {
    return null;
  }
  const existing = await getCardioSessionByWorkoutItem(db, item.id);
  if (existing) {
    return existing;
  }
  return createPlannedCardioSessionForItem(db, { item, now });
}
