import { planLoadParamsSchema, type PlanLoadParams } from '@/domain/programs/load-params';
import {
  distanceFromPoolLengths,
  type CardioActualParams,
} from '@/domain/workout/cardio-params';
import type { WorkoutItemStatus } from '@/domain/workout/constants';

const DISTANCE_TOLERANCE_METERS = 1;
const DURATION_TOLERANCE_SECONDS = 15;

export type CardioPlanGoals = {
  distanceMeters: number | null;
  durationSeconds: number | null;
  freeForm: boolean;
  kind: Exclude<PlanLoadParams['kind'], 'strength'> | null;
};

export type CardioCompletionProgress = {
  planDistanceMeters: number | null;
  planDurationSeconds: number | null;
  actualDistanceMeters: number | null;
  actualDurationSeconds: number | null;
  /** Может быть > 100 при превышении цели. null если нет сопоставимой цели. */
  completionPercent: number | null;
  /** Отклонение факта времени от плана (сек); не влияет на статус при достигнутой дистанции. */
  durationDeviationSeconds: number | null;
  primaryMetric: 'distance' | 'duration' | 'none';
};

/**
 * Нормализованная фактическая дистанция в метрах.
 * Режим дорожек: всегда длины × длина бассейна (не доверяем устаревшим meters).
 * Режим метров / SEGMENTS: подтверждённые distanceMeters.
 */
export function normalizeActualDistanceMeters(actual: CardioActualParams): number | null {
  if (actual.kind === 'swimming') {
    if (
      (actual.distanceInputMode === 'lengths' || actual.poolLengths != null) &&
      actual.poolLengths != null &&
      actual.poolLengthMeters > 0 &&
      Number.isFinite(actual.poolLengths)
    ) {
      // В режиме дорожек источник истины — число длин, не поле meters.
      if (actual.distanceInputMode === 'lengths') {
        return distanceFromPoolLengths(actual.poolLengthMeters, actual.poolLengths);
      }
    }
    if (actual.distanceMeters != null && Number.isFinite(actual.distanceMeters)) {
      return actual.distanceMeters;
    }
    if (
      actual.poolLengths != null &&
      actual.poolLengthMeters > 0 &&
      Number.isFinite(actual.poolLengths)
    ) {
      return distanceFromPoolLengths(actual.poolLengthMeters, actual.poolLengths);
    }
    return null;
  }
  if (actual.distanceMeters != null && Number.isFinite(actual.distanceMeters)) {
    return actual.distanceMeters;
  }
  return null;
}

export function normalizeActualDurationSeconds(actual: CardioActualParams): number | null {
  if (actual.durationSeconds != null && Number.isFinite(actual.durationSeconds)) {
    return actual.durationSeconds;
  }
  return null;
}

export function normalizeCardioPlanGoals(planParamsJson: string): CardioPlanGoals {
  const parsed = planLoadParamsSchema.safeParse(JSON.parse(planParamsJson));
  if (!parsed.success || parsed.data.kind === 'strength') {
    return {
      distanceMeters: null,
      durationSeconds: null,
      freeForm: false,
      kind: null,
    };
  }
  const plan = parsed.data;
  const freeForm = plan.freeForm === true;
  if (plan.kind === 'swimming') {
    return {
      distanceMeters: plan.distanceMeters > 0 ? plan.distanceMeters : null,
      durationSeconds:
        plan.durationSeconds != null && plan.durationSeconds > 0 ? plan.durationSeconds : null,
      freeForm,
      kind: 'swimming',
    };
  }
  if (plan.kind === 'bike') {
    return {
      distanceMeters:
        plan.distanceMeters != null && plan.distanceMeters > 0 ? plan.distanceMeters : null,
      durationSeconds:
        plan.durationSeconds != null && plan.durationSeconds > 0 ? plan.durationSeconds : null,
      freeForm,
      kind: 'bike',
    };
  }
  return {
    distanceMeters:
      plan.distanceMeters != null && plan.distanceMeters > 0 ? plan.distanceMeters : null,
    durationSeconds:
      plan.durationSeconds != null && plan.durationSeconds > 0 ? plan.durationSeconds : null,
    freeForm,
    kind: 'treadmill',
  };
}

export function buildCardioCompletionProgress(input: {
  planParamsJson: string;
  actual: CardioActualParams;
}): CardioCompletionProgress {
  const goals = normalizeCardioPlanGoals(input.planParamsJson);
  const actualDistanceMeters = normalizeActualDistanceMeters(input.actual);
  const actualDurationSeconds = normalizeActualDurationSeconds(input.actual);

  let primaryMetric: CardioCompletionProgress['primaryMetric'] = 'none';
  let completionPercent: number | null = null;

  if (goals.distanceMeters != null && goals.distanceMeters > 0) {
    primaryMetric = 'distance';
    if (actualDistanceMeters != null) {
      completionPercent = Math.round((actualDistanceMeters / goals.distanceMeters) * 100);
    }
  } else if (goals.durationSeconds != null && goals.durationSeconds > 0) {
    primaryMetric = 'duration';
    if (actualDurationSeconds != null) {
      completionPercent = Math.round((actualDurationSeconds / goals.durationSeconds) * 100);
    }
  }

  const durationDeviationSeconds =
    goals.durationSeconds != null && actualDurationSeconds != null
      ? actualDurationSeconds - goals.durationSeconds
      : null;

  return {
    planDistanceMeters: goals.distanceMeters,
    planDurationSeconds: goals.durationSeconds,
    actualDistanceMeters,
    actualDurationSeconds,
    completionPercent,
    durationDeviationSeconds,
    primaryMetric,
  };
}

function meetsDistance(planMeters: number, actualMeters: number | null): 'completed' | 'partial' | 'unknown' {
  if (actualMeters == null) {
    return 'unknown';
  }
  if (actualMeters + DISTANCE_TOLERANCE_METERS < planMeters) {
    return 'partial';
  }
  return 'completed';
}

function meetsDuration(
  planSeconds: number,
  actualSeconds: number | null,
): 'completed' | 'partial' | 'unknown' {
  if (actualSeconds == null) {
    return 'unknown';
  }
  if (actualSeconds + DURATION_TOLERANCE_SECONDS < planSeconds) {
    return 'partial';
  }
  return 'completed';
}

/**
 * Степень выполнения плана после явного завершения упражнения.
 * CONFIRMED ≠ автоматически COMPLETED.
 *
 * Приоритет: положительная плановая дистанция (м) → иначе продолжительность (с).
 * Доп. параметры нагрузки (сопротивление, наклон, стиль…) не понижают статус.
 */
export function resolveCardioItemCompletionStatus(input: {
  addSource: 'FROM_PLAN' | 'ADDED' | 'REPLACEMENT';
  planParamsJson: string;
  actual: CardioActualParams;
}): Extract<WorkoutItemStatus, 'COMPLETED' | 'PARTIAL'> {
  const goals = normalizeCardioPlanGoals(input.planParamsJson);
  const actualDistance = normalizeActualDistanceMeters(input.actual);
  const actualDuration = normalizeActualDurationSeconds(input.actual);
  const hasFact = actualDistance != null || actualDuration != null;
  const isFreeBlock = input.addSource === 'ADDED' || goals.freeForm;
  const hasDistanceGoal = goals.distanceMeters != null && goals.distanceMeters > 0;
  const hasDurationGoal = goals.durationSeconds != null && goals.durationSeconds > 0;

  // Свободное без положительной цели — COMPLETED при факте (не PARTIAL из‑за «нет цели»).
  if (isFreeBlock && !hasDistanceGoal && !hasDurationGoal) {
    return hasFact ? 'COMPLETED' : 'PARTIAL';
  }

  if (!goals.kind || input.actual.kind !== goals.kind) {
    // Свободный блок с плейсхолдер-планом того же kind всё же сравниваем ниже,
    // если kind совпал; иначе без сопоставимого плана — факт = COMPLETED для free.
    if (isFreeBlock) {
      return hasFact ? 'COMPLETED' : 'PARTIAL';
    }
    return 'PARTIAL';
  }

  if (hasDistanceGoal) {
    const result = meetsDistance(goals.distanceMeters!, actualDistance);
    if (result === 'completed') {
      return 'COMPLETED';
    }
    return 'PARTIAL';
  }

  if (hasDurationGoal) {
    const result = meetsDuration(goals.durationSeconds!, actualDuration);
    if (result === 'completed') {
      return 'COMPLETED';
    }
    return 'PARTIAL';
  }

  // Нет положительных целей в плане — COMPLETED при наличии факта.
  return hasFact ? 'COMPLETED' : 'PARTIAL';
}

/** Форматирование компактной строки прогресса для UI. */
export function formatCardioProgressLine(progress: CardioCompletionProgress): string | null {
  if (progress.primaryMetric === 'distance' && progress.planDistanceMeters != null) {
    const planLabel = formatDistanceLabel(progress.planDistanceMeters);
    const factLabel =
      progress.actualDistanceMeters != null
        ? formatDistanceLabel(progress.actualDistanceMeters)
        : '—';
    const percent =
      progress.completionPercent != null ? `${progress.completionPercent}%` : '—';
    return `План: ${planLabel}. Факт: ${factLabel}. Выполнение: ${percent}.`;
  }
  if (progress.primaryMetric === 'duration' && progress.planDurationSeconds != null) {
    const planLabel = formatDurationLabel(progress.planDurationSeconds);
    const factLabel =
      progress.actualDurationSeconds != null
        ? formatDurationLabel(progress.actualDurationSeconds)
        : '—';
    const percent =
      progress.completionPercent != null ? `${progress.completionPercent}%` : '—';
    return `План: ${planLabel}. Факт: ${factLabel}. Выполнение: ${percent}.`;
  }
  return null;
}

function formatDistanceLabel(meters: number): string {
  if (meters >= 1000 && meters % 1000 === 0) {
    return `${meters / 1000} км`;
  }
  if (meters >= 1000) {
    const km = Math.round((meters / 1000) * 100) / 100;
    return `${String(km).replace('.', ',')} км`;
  }
  return `${Math.round(meters)} м`;
}

function formatDurationLabel(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return `${minutes} мин`;
  }
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem > 0 ? `${hours} ч ${rem} мин` : `${hours} ч`;
}
