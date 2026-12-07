import type { SQLiteDatabase } from 'expo-sqlite';

import { getCardioSessionByWorkoutItem } from '@/database/repositories/cardio-sessions-repository';
import { listStrengthSetsByWorkoutItem } from '@/database/repositories/strength-sets-repository';
import { listWorkoutItemsBySession } from '@/database/repositories/workout-items-repository';
import { listWorkoutSessions } from '@/database/repositories/workout-sessions-repository';
import { isCardioLoadKind, type CardioLoadKind } from '@/domain/exercises/constants';
import { TREADMILL_MODE_LABEL } from '@/domain/programs/constants';
import {
  avgSpeedKmh,
  cardioActualParamsSchema,
  formatPaceMmSs,
  formatSpeedKmh,
  treadmillPaceSecondsPerKm,
} from '@/domain/workout/cardio-params';
import type { WeightAccountingMode } from '@/domain/workout/constants';
import type { StrengthSet } from '@/domain/workout/schemas';
import { formatDisplayDate } from '@/utils/display-date';

export type PreviousComparableResult = {
  localDate: string;
  displayDate: string;
  workingSets: readonly {
    weightKg: number | null;
    reps: number;
  }[];
  summaryLabel: string;
};

function sameEquipmentContext(left: {
  equipmentId: string | null;
  weightAccountingMode: WeightAccountingMode;
  implementCount: number | null;
  side: StrengthSet['side'];
}, right: {
  equipmentId: string | null;
  weightAccountingMode: WeightAccountingMode;
  implementCount: number | null;
  side: StrengthSet['side'];
}): boolean {
  if (left.equipmentId !== right.equipmentId) {
    return false;
  }
  if (left.weightAccountingMode !== right.weightAccountingMode) {
    return false;
  }
  if ((left.implementCount ?? null) !== (right.implementCount ?? null)) {
    return false;
  }
  if ((left.side ?? 'NA') !== (right.side ?? 'NA')) {
    return false;
  }
  return true;
}

function formatWorkingSummary(
  sets: readonly { weightKg: number | null; reps: number }[],
): string {
  if (sets.length === 0) {
    return 'Нет рабочих подходов';
  }
  const weights = new Set(sets.map((set) => set.weightKg));
  if (weights.size === 1) {
    const weight = sets[0]!.weightKg;
    const weightLabel = weight === null ? '—' : `${weight}`;
    const reps = sets.map((set) => String(set.reps)).join('/');
    return `${weightLabel} кг × ${reps}`;
  }
  return sets
    .map((set) => `${set.weightKg === null ? '—' : set.weightKg}×${set.reps}`)
    .join(', ');
}

/**
 * Последний сопоставимый рабочий результат по exercise + equipment + режиму веса.
 * Текущая сессия и DISCARDED не участвуют; разминка не является основным результатом.
 */
export async function findPreviousComparableResult(
  db: SQLiteDatabase,
  input: {
    currentSessionId: string;
    exerciseId: string;
    equipmentId: string | null;
    weightAccountingMode: WeightAccountingMode;
    implementCount: number | null;
    side: StrengthSet['side'];
  },
): Promise<PreviousComparableResult | null> {
  const sessions = await listWorkoutSessions(db, { limit: 80 });
  const candidates = sessions.filter(
    (session) =>
      session.id !== input.currentSessionId &&
      session.status !== 'DISCARDED' &&
      (session.status === 'COMPLETED' ||
        session.status === 'PARTIALLY_COMPLETED' ||
        session.status === 'ABANDONED'),
  );

  for (const session of candidates) {
    const items = await listWorkoutItemsBySession(db, session.id);
    const matchingItems = items.filter(
      (item) =>
        item.exerciseId === input.exerciseId &&
        item.loadKind === 'strength' &&
        item.status !== 'SKIPPED' &&
        item.status !== 'REPLACED',
    );

    for (const item of matchingItems) {
      const sets = await listStrengthSetsByWorkoutItem(db, item.id);
      const confirmedWorking = sets
        .filter(
          (set) =>
            set.status === 'CONFIRMED' &&
            set.setType === 'WORKING' &&
            set.actualReps !== null &&
            set.actualReps > 0 &&
            sameEquipmentContext(
              {
                equipmentId: set.equipmentId ?? item.equipmentId,
                weightAccountingMode: set.weightAccountingMode,
                implementCount: set.implementCount,
                side: set.side,
              },
              {
                equipmentId: input.equipmentId,
                weightAccountingMode: input.weightAccountingMode,
                implementCount: input.implementCount,
                side: input.side,
              },
            ),
        )
        .sort((a, b) => a.setIndex - b.setIndex);

      if (confirmedWorking.length === 0) {
        continue;
      }

      const workingSets = confirmedWorking.map((set) => ({
        weightKg: set.actualWeightKg,
        reps: set.actualReps!,
      }));

      return {
        localDate: session.localDate,
        displayDate: formatDisplayDate(session.localDate),
        workingSets,
        summaryLabel: formatWorkingSummary(workingSets),
      };
    }
  }

  return null;
}

function formatCardioSummary(
  loadKind: CardioLoadKind,
  actual: ReturnType<typeof cardioActualParamsSchema.parse>,
): string {
  const parts: string[] = [];
  if (actual.kind === 'swimming') {
    if (actual.distanceMeters != null) {
      parts.push(`${Math.round(actual.distanceMeters)} м`);
    }
    if (actual.durationSeconds != null) {
      parts.push(`${Math.round(actual.durationSeconds / 60)} мин`);
    }
    return parts.join(' · ') || 'Результат';
  }
  if (actual.kind === 'bike') {
    if (actual.distanceMeters != null) {
      parts.push(`${Math.round((actual.distanceMeters / 1000) * 10) / 10} км`);
    }
    if (actual.durationSeconds != null) {
      parts.push(`${Math.round(actual.durationSeconds / 60)} мин`);
    }
    if (actual.resistanceLevel != null) {
      parts.push(`ур. ${actual.resistanceLevel}`);
    }
    const speed = formatSpeedKmh(avgSpeedKmh(actual.distanceMeters, actual.durationSeconds));
    if (speed) {
      parts.push(`${speed} км/ч`);
    }
    return parts.join(' · ') || 'Результат';
  }
  if (actual.distanceMeters != null) {
    parts.push(`${Math.round((actual.distanceMeters / 1000) * 10) / 10} км`);
  }
  if (actual.durationSeconds != null) {
    parts.push(`${Math.round(actual.durationSeconds / 60)} мин`);
  }
  if (actual.mode) {
    parts.push(TREADMILL_MODE_LABEL[actual.mode]);
  }
  const speed = formatSpeedKmh(avgSpeedKmh(actual.distanceMeters, actual.durationSeconds));
  if (speed) {
    parts.push(`${speed} км/ч`);
  }
  const pace = formatPaceMmSs(
    treadmillPaceSecondsPerKm(actual.distanceMeters, actual.durationSeconds),
  );
  if (pace) {
    parts.push(`${pace}/км`);
  }
  if (actual.inclinePercent != null) {
    parts.push(`наклон ${actual.inclinePercent}%`);
  }
  void loadKind;
  return parts.join(' · ') || 'Результат';
}

/**
 * Предыдущий CONFIRMED кардиорезультат того же exercise + loadKind.
 * Для treadmill режим должен совпадать; оборудование учитывается при наличии.
 */
export async function findPreviousComparableCardioResult(
  db: SQLiteDatabase,
  input: {
    currentSessionId: string;
    exerciseId: string;
    equipmentId: string | null;
    loadKind: CardioLoadKind;
    /** Для treadmill — сопоставимый режим; null = любой. */
    mode?: string | null;
  },
): Promise<PreviousComparableResult | null> {
  const sessions = await listWorkoutSessions(db, { limit: 80 });
  const candidates = sessions.filter(
    (session) =>
      session.id !== input.currentSessionId &&
      session.status !== 'DISCARDED' &&
      (session.status === 'COMPLETED' ||
        session.status === 'PARTIALLY_COMPLETED' ||
        session.status === 'ABANDONED'),
  );

  for (const session of candidates) {
    if (session.id === input.currentSessionId) {
      continue;
    }
    const items = await listWorkoutItemsBySession(db, session.id);
    const matchingItems = items.filter(
      (item) =>
        item.exerciseId === input.exerciseId &&
        item.loadKind === input.loadKind &&
        isCardioLoadKind(item.loadKind) &&
        item.status !== 'SKIPPED' &&
        item.status !== 'REPLACED',
    );

    for (const item of matchingItems) {
      if (input.equipmentId != null && item.equipmentId !== input.equipmentId) {
        continue;
      }
      const cardio = await getCardioSessionByWorkoutItem(db, item.id);
      if (!cardio || cardio.status !== 'CONFIRMED') {
        continue;
      }
      const parsed = cardioActualParamsSchema.safeParse(JSON.parse(cardio.actualParamsJson));
      if (!parsed.success || parsed.data.kind !== input.loadKind) {
        continue;
      }
      if (
        input.loadKind === 'treadmill' &&
        parsed.data.kind === 'treadmill' &&
        input.mode != null &&
        parsed.data.mode != null &&
        parsed.data.mode !== input.mode
      ) {
        continue;
      }
      return {
        localDate: session.localDate,
        displayDate: formatDisplayDate(session.localDate),
        workingSets: [],
        summaryLabel: formatCardioSummary(input.loadKind, parsed.data),
      };
    }
  }

  return null;
}
