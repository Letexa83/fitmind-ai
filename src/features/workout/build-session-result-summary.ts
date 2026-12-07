import type { SQLiteDatabase } from 'expo-sqlite';

import { listConfirmedCardioBySession } from '@/database/repositories/cardio-sessions-repository';
import { listStrengthSetsByWorkoutItem } from '@/database/repositories/strength-sets-repository';
import { listWorkoutItemsBySession } from '@/database/repositories/workout-items-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { cardioActualParamsSchema } from '@/domain/workout/cardio-params';
import type { WorkoutSession } from '@/domain/workout/schemas';
import { computeStrengthVolume } from '@/domain/workout/strength-volume';
import { loadSessionCardMetrics } from '@/features/workout/session-card-metrics';

export type ExerciseResultRow = {
  itemId: string;
  name: string;
  loadKind: string;
  status: string;
  detail: string | null;
};

export type SessionResultSummary = {
  session: WorkoutSession;
  durationSeconds: number | null;
  durationKnown: boolean;
  plannedCompleted: number;
  plannedPartial: number;
  plannedTotal: number;
  freeOrAddedCompleted: number;
  workingSets: number;
  warmupSets: number;
  confirmedReps: number | null;
  strengthVolumeKg: number | null;
  strengthVolumeKnown: boolean;
  planPercent: number | null;
  swim: { distanceMeters: number | null; durationSeconds: number | null; detail: string | null };
  bike: { distanceMeters: number | null; durationSeconds: number | null; detail: string | null };
  treadmill: {
    distanceMeters: number | null;
    durationSeconds: number | null;
    detail: string | null;
  };
  exercises: ExerciseResultRow[];
};

function formatDurationLabel(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) {
    return `${h} ч ${m} мин`;
  }
  return `${m} мин`;
}

export function formatKnownDuration(seconds: number | null, known: boolean): string | null {
  if (!known || seconds == null) {
    return null;
  }
  return formatDurationLabel(seconds);
}

export async function buildSessionResultSummary(
  db: SQLiteDatabase,
  sessionId: string,
): Promise<SessionResultSummary> {
  const session = await getWorkoutSession(db, sessionId);
  if (!session) {
    throw new Error('Тренировка не найдена.');
  }

  const metrics = await loadSessionCardMetrics(db, session);
  const items = await listWorkoutItemsBySession(db, sessionId);
  const planned = items.filter((item) => item.addSource === 'FROM_PLAN');
  const plannedCompleted = planned.filter((item) => item.status === 'COMPLETED').length;
  const plannedPartial = planned.filter((item) => item.status === 'PARTIAL').length;
  const freeOrAddedCompleted = items.filter(
    (item) =>
      item.addSource !== 'FROM_PLAN' &&
      (item.status === 'COMPLETED' || item.status === 'PARTIAL'),
  ).length;

  let workingSets = 0;
  let warmupSets = 0;
  let confirmedReps = 0;
  let repsKnown = true;
  let hasStrength = false;
  const volumeInputs: Parameters<typeof computeStrengthVolume>[0][number][] = [];

  const exercises: ExerciseResultRow[] = [];

  for (const item of items) {
    if (item.loadKind === 'strength') {
      const sets = await listStrengthSetsByWorkoutItem(db, item.id);
      const confirmed = sets.filter((set) => set.status === 'CONFIRMED');
      for (const set of confirmed) {
        hasStrength = true;
        if (set.setType === 'WARMUP') {
          warmupSets += 1;
        } else {
          workingSets += 1;
        }
        if (set.actualReps == null) {
          repsKnown = false;
        } else {
          confirmedReps += set.actualReps;
        }
        volumeInputs.push({
          status: 'CONFIRMED',
          setType: set.setType === 'WARMUP' ? 'WARMUP' : 'WORKING',
          actualWeightKg: set.actualWeightKg,
          actualReps: set.actualReps,
          weightAccountingMode: set.weightAccountingMode,
          implementCount: set.implementCount,
          side: set.side,
        });
      }
      exercises.push({
        itemId: item.id,
        name: item.exerciseNameSnapshot,
        loadKind: item.loadKind,
        status: item.status,
        detail:
          confirmed.length > 0
            ? `${confirmed.filter((s) => s.setType !== 'WARMUP').length} раб. подх.`
            : null,
      });
    } else {
      exercises.push({
        itemId: item.id,
        name: item.exerciseNameSnapshot,
        loadKind: item.loadKind,
        status: item.status,
        detail: null,
      });
    }
  }

  const volume = computeStrengthVolume(volumeInputs);
  const strengthVolumeKnown = hasStrength && volume.totalVolumeKg != null && !volume.hasUnsupportedVolume;
  const strengthVolumeKg = strengthVolumeKnown ? Math.round(volume.totalVolumeKg!) : null;

  const cardioRows = await listConfirmedCardioBySession(db, sessionId);
  let swimDetail: string | null = null;
  let bikeDetail: string | null = null;
  let treadmillDetail: string | null = null;
  for (const row of cardioRows) {
    try {
      const actual = cardioActualParamsSchema.parse(JSON.parse(row.actualParamsJson));
      if (actual.kind === 'swimming') {
        const lengths = actual.poolLengths;
        const pool = actual.poolLengthMeters;
        if (lengths != null && pool != null) {
          swimDetail = `${lengths} дорожки по ${pool} м`;
        }
      }
      if (actual.kind === 'bike') {
        const mins =
          metrics.bikeDurationSeconds != null
            ? Math.round(metrics.bikeDurationSeconds / 60)
            : null;
        if (mins != null) {
          bikeDetail = `${mins} мин`;
        }
      }
      if (actual.kind === 'treadmill') {
        const mins =
          metrics.treadmillDurationSeconds != null
            ? Math.round(metrics.treadmillDurationSeconds / 60)
            : null;
        if (mins != null) {
          treadmillDetail = `${mins} мин`;
        }
      }
    } catch {
      // пропускаем битый JSON
    }
  }

  const durationKnown = session.durationSeconds != null || metrics.durationSeconds > 0;
  const durationSeconds = session.durationSeconds ?? (durationKnown ? metrics.durationSeconds : null);

  const planPercent =
    session.source === 'FREE' || session.source === 'MANUAL' || planned.length === 0
      ? null
      : Math.round((plannedCompleted / planned.length) * 100);

  return {
    session,
    durationSeconds,
    durationKnown: durationSeconds != null,
    plannedCompleted,
    plannedPartial,
    plannedTotal: planned.length,
    freeOrAddedCompleted,
    workingSets,
    warmupSets,
    confirmedReps: hasStrength && repsKnown ? confirmedReps : null,
    strengthVolumeKg,
    strengthVolumeKnown,
    planPercent,
    swim: {
      distanceMeters: metrics.swimDistanceMeters,
      durationSeconds: metrics.swimDurationSeconds,
      detail: swimDetail,
    },
    bike: {
      distanceMeters: metrics.bikeDistanceMeters,
      durationSeconds: metrics.bikeDurationSeconds,
      detail: bikeDetail,
    },
    treadmill: {
      distanceMeters: metrics.treadmillDistanceMeters,
      durationSeconds: metrics.treadmillDurationSeconds,
      detail: treadmillDetail,
    },
    exercises,
  };
}
