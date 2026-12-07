import type { SQLiteDatabase } from 'expo-sqlite';

import { listStrengthSetsByWorkoutItem } from '@/database/repositories/strength-sets-repository';
import { listWorkoutItemsBySession } from '@/database/repositories/workout-items-repository';
import { listWorkoutSessions } from '@/database/repositories/workout-sessions-repository';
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
