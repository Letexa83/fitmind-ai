import type { WeightAccountingMode } from '@/domain/workout/constants';

export type StrengthVolumeSetInput = {
  status: 'PLANNED' | 'CONFIRMED' | 'CANCELLED';
  setType: 'WARMUP' | 'WORKING';
  actualWeightKg: number | null;
  actualReps: number | null;
  weightAccountingMode: WeightAccountingMode;
  implementCount: number | null;
  side: 'LEFT' | 'RIGHT' | 'BOTH' | 'NA' | null;
};

export type StrengthVolumeBreakdown = {
  workingVolumeKg: number | null;
  warmupVolumeKg: number | null;
  totalVolumeKg: number | null;
  workingSetsCounted: number;
  warmupSetsCounted: number;
  skippedUnsupported: number;
  /** true, если часть подходов не даёт сопоставимый тоннаж. */
  hasUnsupportedVolume: boolean;
};

/**
 * Эффективная нагрузка одного подхода для тоннажа.
 * null — объём для этого подхода не рассчитывается.
 */
export function effectiveLoadKgForVolume(input: {
  weightKg: number | null;
  weightAccountingMode: WeightAccountingMode;
  implementCount: number | null;
}): number | null {
  if (input.weightKg === null) {
    return null;
  }
  const weight = input.weightKg;
  if (!Number.isFinite(weight) || weight < 0) {
    return null;
  }

  switch (input.weightAccountingMode) {
    case 'PER_DUMBBELL': {
      const count = input.implementCount && input.implementCount > 0 ? input.implementCount : 2;
      return weight * count;
    }
    case 'PAIR_TOTAL':
    case 'STACK':
    case 'BARBELL_WITH_BAR':
    case 'ADDED_WEIGHT':
      return weight;
    case 'BODYWEIGHT':
    case 'COUNTERWEIGHT':
    case 'UNSUPPORTED':
      return null;
    default:
      return null;
  }
}

/**
 * Чистый расчёт силового объёма по подтверждённым подходам.
 * Неподтверждённые и CANCELLED не входят.
 */
export function computeStrengthVolume(
  sets: readonly StrengthVolumeSetInput[],
): StrengthVolumeBreakdown {
  let workingVolumeKg = 0;
  let warmupVolumeKg = 0;
  let workingSetsCounted = 0;
  let warmupSetsCounted = 0;
  let skippedUnsupported = 0;
  let hasWorkingVolume = false;
  let hasWarmupVolume = false;

  for (const set of sets) {
    if (set.status !== 'CONFIRMED') {
      continue;
    }
    if (set.actualReps === null || set.actualReps <= 0) {
      continue;
    }

    const load = effectiveLoadKgForVolume({
      weightKg: set.actualWeightKg,
      weightAccountingMode: set.weightAccountingMode,
      implementCount: set.implementCount,
    });

    if (load === null) {
      skippedUnsupported += 1;
      continue;
    }

    // Односторонние: не удваивать вес и повторы одновременно.
    // LEFT/RIGHT — один проход; BOTH — уже в implementCount/режиме учёта.
    const volume = load * set.actualReps;

    if (set.setType === 'WARMUP') {
      warmupVolumeKg += volume;
      warmupSetsCounted += 1;
      hasWarmupVolume = true;
    } else {
      workingVolumeKg += volume;
      workingSetsCounted += 1;
      hasWorkingVolume = true;
    }
  }

  const hasAny = hasWorkingVolume || hasWarmupVolume;
  return {
    workingVolumeKg: hasWorkingVolume ? workingVolumeKg : null,
    warmupVolumeKg: hasWarmupVolume ? warmupVolumeKg : null,
    totalVolumeKg: hasAny ? workingVolumeKg + warmupVolumeKg : null,
    workingSetsCounted,
    warmupSetsCounted,
    skippedUnsupported,
    hasUnsupportedVolume: skippedUnsupported > 0,
  };
}
