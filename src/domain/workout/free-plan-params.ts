import type { LoadKind } from '@/domain/exercises/constants';
import { SWIM_STROKES, type SwimStroke } from '@/domain/programs/constants';
import type { PlanLoadParams } from '@/domain/programs/load-params';
import { planLoadParamsSchema } from '@/domain/programs/load-params';

export type FreePlanHints = {
  dumbbellWeightMode: 'per_dumbbell' | 'pair_total' | null;
  preferredPoolLengthMeters: number | null;
  preferredSwimStroke: string | null;
};

function resolveSwimStroke(value: string | null): SwimStroke {
  if (value && (SWIM_STROKES as readonly string[]).includes(value)) {
    return value as SwimStroke;
  }
  return 'breaststroke';
}

/**
 * Параметры для FREE / ADDED / MANUAL без исходного плана.
 * Справочные рекомендации НЕ записываются как цели.
 */
export function buildFreeFormPlanParams(
  loadKind: LoadKind,
  hints: FreePlanHints,
): PlanLoadParams {
  if (loadKind === 'strength') {
    return {
      kind: 'strength',
      sets: 0,
      minReps: 1,
      maxReps: 1,
      weightKg: null,
      restSeconds: null,
      warmupRestSeconds: null,
      autoStartRestTimer: null,
      targetRir: null,
      dumbbellWeightMode: hints.dumbbellWeightMode,
      notes: null,
      freeForm: true,
    };
  }
  if (loadKind === 'swimming') {
    return {
      kind: 'swimming',
      distanceMeters: null,
      durationSeconds: null,
      poolLengthMeters: hints.preferredPoolLengthMeters ?? 25,
      stroke: resolveSwimStroke(hints.preferredSwimStroke),
      targetIntensity: null,
      notes: null,
      freeForm: true,
    };
  }
  if (loadKind === 'treadmill') {
    return {
      kind: 'treadmill',
      distanceMeters: null,
      durationSeconds: null,
      mode: 'walking',
      targetSpeedKmh: null,
      inclinePercent: null,
      targetIntensity: null,
      notes: null,
      freeForm: true,
    };
  }
  if (loadKind === 'bike') {
    return {
      kind: 'bike',
      distanceMeters: null,
      durationSeconds: null,
      resistanceLevel: null,
      targetIntensity: null,
      notes: null,
      freeForm: true,
    };
  }
  throw new Error('Этот тип упражнения нельзя добавить без плана.');
}

export function freeFormPlanParamsJson(loadKind: LoadKind, hints: FreePlanHints): string {
  return JSON.stringify(buildFreeFormPlanParams(loadKind, hints));
}

export function isFreeFormPlanParamsJson(planParamsJson: string): boolean {
  try {
    const parsed = planLoadParamsSchema.safeParse(JSON.parse(planParamsJson));
    return parsed.success && parsed.data.freeForm === true;
  } catch {
    return false;
  }
}

/** Есть ли реальная плановая цель (не freeForm и не нулевые плейсхолдеры). */
export function hasActivePlanGoals(planParamsJson: string): boolean {
  try {
    const parsed = planLoadParamsSchema.safeParse(JSON.parse(planParamsJson));
    if (!parsed.success || parsed.data.freeForm === true) {
      return false;
    }
    const plan = parsed.data;
    if (plan.kind === 'strength') {
      return plan.sets > 0;
    }
    if (plan.kind === 'swimming') {
      return (
        (plan.distanceMeters != null && plan.distanceMeters > 0) ||
        (plan.durationSeconds != null && plan.durationSeconds > 0)
      );
    }
    return (
      (plan.distanceMeters != null && plan.distanceMeters > 0) ||
      (plan.durationSeconds != null && plan.durationSeconds > 0)
    );
  } catch {
    return false;
  }
}
