import type { SQLiteDatabase } from 'expo-sqlite';

import { listConfirmedCardioBySession } from '@/database/repositories/cardio-sessions-repository';
import { listWorkoutItemsBySession } from '@/database/repositories/workout-items-repository';
import { countConfirmedResults } from '@/database/repositories/workout-sessions-repository';
import { cardioActualParamsSchema } from '@/domain/workout/cardio-params';
import type { WorkoutSession } from '@/domain/workout/schemas';
import { computeActiveDurationSeconds, isOpenWorkoutSessionStatus } from '@/domain/workout/lifecycle';
import { nowIsoUtc } from '@/utils/datetime';

export type SessionCardMetrics = {
  durationSeconds: number;
  completedExerciseCount: number;
  /** Подтверждённые силовые подходы + кардиоблоки (для защиты discard). */
  confirmedSetCount: number;
  confirmedStrengthSets: number;
  swimDistanceMeters: number | null;
  swimDurationSeconds: number | null;
  bikeDistanceMeters: number | null;
  bikeDurationSeconds: number | null;
  treadmillDistanceMeters: number | null;
  treadmillDurationSeconds: number | null;
  /** Компактная строка известных фактов для карточки. */
  activitySummary: string | null;
  plannedExerciseCount: number | null;
  plannedCompletedCount: number | null;
};

function formatActivitySummary(input: {
  confirmedStrengthSets: number;
  swimDistanceMeters: number | null;
  swimDurationSeconds: number | null;
  bikeDistanceMeters: number | null;
  bikeDurationSeconds: number | null;
  treadmillDistanceMeters: number | null;
  treadmillDurationSeconds: number | null;
}): string | null {
  const parts: string[] = [];
  if (input.confirmedStrengthSets > 0) {
    parts.push(`${input.confirmedStrengthSets} подх.`);
  }
  if (input.swimDistanceMeters != null || input.swimDurationSeconds != null) {
    const swim: string[] = ['Плавание'];
    if (input.swimDistanceMeters != null) {
      swim.push(`${Math.round(input.swimDistanceMeters)} м`);
    }
    if (input.swimDurationSeconds != null) {
      swim.push(`${Math.round(input.swimDurationSeconds / 60)} мин`);
    }
    parts.push(swim.join(' '));
  }
  if (input.bikeDistanceMeters != null || input.bikeDurationSeconds != null) {
    const bike: string[] = ['Велотренажёр'];
    if (input.bikeDistanceMeters != null) {
      const km = Math.round((input.bikeDistanceMeters / 1000) * 10) / 10;
      bike.push(`${km} км`);
    }
    if (input.bikeDurationSeconds != null) {
      bike.push(`${Math.round(input.bikeDurationSeconds / 60)} мин`);
    }
    parts.push(bike.join(' '));
  }
  if (input.treadmillDistanceMeters != null || input.treadmillDurationSeconds != null) {
    const treadmill: string[] = ['Беговая дорожка'];
    if (input.treadmillDistanceMeters != null) {
      const km = Math.round((input.treadmillDistanceMeters / 1000) * 10) / 10;
      treadmill.push(`${km} км`);
    }
    if (input.treadmillDurationSeconds != null) {
      treadmill.push(`${Math.round(input.treadmillDurationSeconds / 60)} мин`);
    }
    parts.push(treadmill.join(' '));
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

export async function loadSessionCardMetrics(
  db: SQLiteDatabase,
  session: WorkoutSession,
  nowIso = nowIsoUtc(),
): Promise<SessionCardMetrics> {
  const items = await listWorkoutItemsBySession(db, session.id);
  const confirmedSetCount = await countConfirmedResults(db, session.id);
  const completedExerciseCount = items.filter(
    (item) => item.status === 'COMPLETED' || item.status === 'PARTIAL',
  ).length;

  const planned = items.filter((item) => item.addSource === 'FROM_PLAN');
  const hasPlan = planned.length > 0;
  const plannedCompletedCount = hasPlan
    ? planned.filter((item) => item.status === 'COMPLETED').length
    : null;

  const cardioRows = await listConfirmedCardioBySession(db, session.id);
  let swimDistanceMeters: number | null = null;
  let swimDurationSeconds: number | null = null;
  let swimDistanceKnown = true;
  let swimDurationKnown = true;
  let bikeDistanceMeters: number | null = null;
  let bikeDurationSeconds: number | null = null;
  let bikeDistanceKnown = true;
  let bikeDurationKnown = true;
  let treadmillDistanceMeters: number | null = null;
  let treadmillDurationSeconds: number | null = null;
  let treadmillDistanceKnown = true;
  let treadmillDurationKnown = true;
  let confirmedCardio = 0;

  for (const row of cardioRows) {
    confirmedCardio += 1;
    const parsed = cardioActualParamsSchema.safeParse(JSON.parse(row.actualParamsJson));
    if (!parsed.success) {
      continue;
    }
    const actual = parsed.data;
    if (actual.kind === 'swimming') {
      if (actual.distanceMeters == null) {
        swimDistanceKnown = false;
      } else {
        swimDistanceMeters = (swimDistanceMeters ?? 0) + actual.distanceMeters;
      }
      if (actual.durationSeconds == null) {
        swimDurationKnown = false;
      } else {
        swimDurationSeconds = (swimDurationSeconds ?? 0) + actual.durationSeconds;
      }
    } else if (actual.kind === 'bike') {
      if (actual.distanceMeters == null) {
        bikeDistanceKnown = false;
      } else {
        bikeDistanceMeters = (bikeDistanceMeters ?? 0) + actual.distanceMeters;
      }
      if (actual.durationSeconds == null) {
        bikeDurationKnown = false;
      } else {
        bikeDurationSeconds = (bikeDurationSeconds ?? 0) + actual.durationSeconds;
      }
    } else if (actual.kind === 'treadmill') {
      if (actual.distanceMeters == null) {
        treadmillDistanceKnown = false;
      } else {
        treadmillDistanceMeters = (treadmillDistanceMeters ?? 0) + actual.distanceMeters;
      }
      if (actual.durationSeconds == null) {
        treadmillDurationKnown = false;
      } else {
        treadmillDurationSeconds = (treadmillDurationSeconds ?? 0) + actual.durationSeconds;
      }
    }
  }

  const confirmedStrengthSets = Math.max(0, confirmedSetCount - confirmedCardio);

  const durationSeconds = isOpenWorkoutSessionStatus(session.status)
    ? computeActiveDurationSeconds({
        startedAt: session.startedAt,
        endedAt: nowIso,
        pauseDurationSeconds: session.pauseDurationSeconds,
      })
    : (session.durationSeconds ?? 0);

  const metricsBase = {
    confirmedStrengthSets,
    swimDistanceMeters: swimDistanceKnown ? swimDistanceMeters : null,
    swimDurationSeconds: swimDurationKnown ? swimDurationSeconds : null,
    bikeDistanceMeters: bikeDistanceKnown ? bikeDistanceMeters : null,
    bikeDurationSeconds: bikeDurationKnown ? bikeDurationSeconds : null,
    treadmillDistanceMeters: treadmillDistanceKnown ? treadmillDistanceMeters : null,
    treadmillDurationSeconds: treadmillDurationKnown ? treadmillDurationSeconds : null,
  };

  return {
    durationSeconds,
    completedExerciseCount,
    confirmedSetCount,
    confirmedStrengthSets,
    swimDistanceMeters: metricsBase.swimDistanceMeters,
    swimDurationSeconds: metricsBase.swimDurationSeconds,
    bikeDistanceMeters: metricsBase.bikeDistanceMeters,
    bikeDurationSeconds: metricsBase.bikeDurationSeconds,
    treadmillDistanceMeters: metricsBase.treadmillDistanceMeters,
    treadmillDurationSeconds: metricsBase.treadmillDurationSeconds,
    activitySummary: formatActivitySummary(metricsBase),
    plannedExerciseCount: hasPlan ? planned.length : null,
    plannedCompletedCount,
  };
}
