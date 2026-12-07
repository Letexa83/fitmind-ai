import { z } from 'zod';

import { SWIM_STROKES, TREADMILL_MODES } from '@/domain/programs/constants';
import { CARDIO_SEGMENT_PRESETS, CARDIO_TOTALS_SOURCES } from '@/domain/workout/constants';

const optionalNote = z.string().trim().max(1000).nullable();

/**
 * Фактические параметры кардио.
 * Единственный источник истины — cardio_sessions.actual_params_json
 * (workout_items.actual_params_json для кардио не используется как копия факта).
 */
export const swimmingActualParamsSchema = z
  .object({
    kind: z.literal('swimming'),
    poolLengthMeters: z.number().positive().max(200),
    /** Режим ввода: метры или число длин бассейна. */
    distanceInputMode: z.enum(['meters', 'lengths']),
    /** Число длин; достоверно только в режиме lengths. */
    poolLengths: z.number().int().min(0).max(2000).nullable(),
    distanceMeters: z.number().min(0).max(100000).nullable(),
    durationSeconds: z.number().int().min(0).max(86400).nullable(),
    activeDurationSeconds: z.number().int().min(0).max(86400).nullable(),
    stroke: z.enum(SWIM_STROKES).nullable(),
    intensity: z.number().int().min(1).max(10).nullable(),
    avgHeartRate: z.number().int().min(30).max(250).nullable(),
    maxHeartRate: z.number().int().min(30).max(250).nullable(),
    stopCount: z.number().int().min(0).max(500).nullable(),
    comment: optionalNote,
  })
  .superRefine((value, context) => {
    if (
      value.activeDurationSeconds != null &&
      value.durationSeconds != null &&
      value.activeDurationSeconds > value.durationSeconds
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Активное время не может превышать общую продолжительность.',
        path: ['activeDurationSeconds'],
      });
    }
    if (value.distanceMeters == null && value.durationSeconds == null) {
      context.addIssue({
        code: 'custom',
        message: 'Укажите дистанцию или продолжительность.',
        path: ['distanceMeters'],
      });
    }
  });

export const bikeActualParamsSchema = z
  .object({
    kind: z.literal('bike'),
    distanceMeters: z.number().min(0).max(500000).nullable(),
    durationSeconds: z.number().int().min(0).max(86400).nullable(),
    resistanceLevel: z.number().int().min(1).max(100).nullable(),
    intensity: z.number().int().min(1).max(10).nullable(),
    avgHeartRate: z.number().int().min(30).max(250).nullable(),
    maxHeartRate: z.number().int().min(30).max(250).nullable(),
    powerWatts: z.number().min(0).max(2000).nullable(),
    cadenceRpm: z.number().min(0).max(300).nullable(),
    comment: optionalNote,
  })
  .superRefine((value, context) => {
    if (value.distanceMeters == null && value.durationSeconds == null) {
      context.addIssue({
        code: 'custom',
        message: 'Укажите дистанцию или продолжительность.',
        path: ['distanceMeters'],
      });
    }
  });

export const treadmillActualParamsSchema = z
  .object({
    kind: z.literal('treadmill'),
    distanceMeters: z.number().min(0).max(500000).nullable(),
    durationSeconds: z.number().int().min(0).max(86400).nullable(),
    mode: z.enum(TREADMILL_MODES).nullable(),
    /** null = неизвестно; 0 = достоверно нулевой наклон. */
    inclinePercent: z.number().min(-30).max(40).nullable(),
    intensity: z.number().int().min(1).max(10).nullable(),
    avgHeartRate: z.number().int().min(30).max(250).nullable(),
    maxHeartRate: z.number().int().min(30).max(250).nullable(),
    /** Оценка с дисплея тренажёра, не расчёт приложения. */
    caloriesFromMachine: z.number().min(0).max(5000).nullable(),
    comment: optionalNote,
  })
  .superRefine((value, context) => {
    if (value.distanceMeters == null && value.durationSeconds == null) {
      context.addIssue({
        code: 'custom',
        message: 'Укажите дистанцию или продолжительность.',
        path: ['distanceMeters'],
      });
    }
  });

export const cardioActualParamsSchema = z.discriminatedUnion('kind', [
  swimmingActualParamsSchema,
  bikeActualParamsSchema,
  treadmillActualParamsSchema,
]);

export type SwimmingActualParams = z.infer<typeof swimmingActualParamsSchema>;
export type BikeActualParams = z.infer<typeof bikeActualParamsSchema>;
export type TreadmillActualParams = z.infer<typeof treadmillActualParamsSchema>;
export type CardioActualParams = z.infer<typeof cardioActualParamsSchema>;

export const cardioIntervalDraftSchema = z.object({
  id: z.string().uuid().optional(),
  sortOrder: z.number().int().min(0).max(500),
  preset: z.enum(CARDIO_SEGMENT_PRESETS).nullable(),
  title: z.string().trim().max(120).nullable(),
  distanceMeters: z.number().min(0).max(100000).nullable(),
  durationSeconds: z.number().int().min(0).max(86400).nullable(),
  stroke: z.enum(SWIM_STROKES).nullable(),
  intensity: z.number().int().min(1).max(10).nullable(),
  fatigue: z.number().int().min(1).max(5).nullable(),
  comment: optionalNote,
});

export type CardioIntervalDraft = z.infer<typeof cardioIntervalDraftSchema>;

export const cardioTotalsSourceSchema = z.enum(CARDIO_TOTALS_SOURCES);

/** Дистанция = длина бассейна × число длин (одна длина = одна дорожка в одну сторону). */
export function distanceFromPoolLengths(
  poolLengthMeters: number,
  lengths: number,
): number {
  return poolLengthMeters * lengths;
}

/**
 * Полные длины из дистанции. Не выдавать за точное число дорожек,
 * если дистанция не кратна длине бассейна.
 */
export function fullPoolLengthsFromDistance(
  poolLengthMeters: number,
  distanceMeters: number,
): { fullLengths: number; exact: boolean } {
  if (poolLengthMeters <= 0) {
    return { fullLengths: 0, exact: false };
  }
  const exact = Math.abs(distanceMeters % poolLengthMeters) < 1e-9;
  return {
    fullLengths: Math.floor(distanceMeters / poolLengthMeters),
    exact,
  };
}

/** Темп на 100 м в секундах; null если нет данных. */
export function swimPaceSecondsPer100m(
  distanceMeters: number | null | undefined,
  durationSeconds: number | null | undefined,
): number | null {
  if (
    distanceMeters == null ||
    durationSeconds == null ||
    distanceMeters <= 0 ||
    durationSeconds <= 0
  ) {
    return null;
  }
  return (durationSeconds / distanceMeters) * 100;
}

export function formatPaceMmSs(paceSeconds: number | null): string | null {
  if (paceSeconds == null || !Number.isFinite(paceSeconds) || paceSeconds <= 0) {
    return null;
  }
  const total = Math.round(paceSeconds);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** Средняя скорость км/ч (общая для вело и беговой дорожки). */
export function avgSpeedKmh(
  distanceMeters: number | null | undefined,
  durationSeconds: number | null | undefined,
): number | null {
  if (
    distanceMeters == null ||
    durationSeconds == null ||
    distanceMeters < 0 ||
    durationSeconds <= 0
  ) {
    return null;
  }
  return distanceMeters / 1000 / (durationSeconds / 3600);
}

/** @deprecated используйте avgSpeedKmh */
export function bikeAvgSpeedKmh(
  distanceMeters: number | null | undefined,
  durationSeconds: number | null | undefined,
): number | null {
  return avgSpeedKmh(distanceMeters, durationSeconds);
}

/** Темп: секунды на 1 км. */
export function treadmillPaceSecondsPerKm(
  distanceMeters: number | null | undefined,
  durationSeconds: number | null | undefined,
): number | null {
  if (
    distanceMeters == null ||
    durationSeconds == null ||
    distanceMeters <= 0 ||
    durationSeconds <= 0
  ) {
    return null;
  }
  return durationSeconds / (distanceMeters / 1000);
}

export function formatSpeedKmh(speed: number | null): string | null {
  if (speed == null || !Number.isFinite(speed)) {
    return null;
  }
  const rounded = Math.round(speed * 10) / 10;
  return `${rounded}`.replace(/\.0$/, '');
}

export type SegmentTotals = {
  distanceMeters: number | null;
  durationSeconds: number | null;
  distanceComplete: boolean;
  durationComplete: boolean;
};

/** Сумма сегментов: неизвестный итог, если хоть один сегмент без значения. */
export function sumSegmentTotals(
  intervals: readonly { distanceMeters: number | null; durationSeconds: number | null }[],
): SegmentTotals {
  if (intervals.length === 0) {
    return {
      distanceMeters: null,
      durationSeconds: null,
      distanceComplete: false,
      durationComplete: false,
    };
  }
  let distanceSum = 0;
  let durationSum = 0;
  let distanceComplete = true;
  let durationComplete = true;
  for (const interval of intervals) {
    if (interval.distanceMeters == null) {
      distanceComplete = false;
    } else {
      distanceSum += interval.distanceMeters;
    }
    if (interval.durationSeconds == null) {
      durationComplete = false;
    } else {
      durationSum += interval.durationSeconds;
    }
  }
  return {
    distanceMeters: distanceComplete ? distanceSum : null,
    durationSeconds: durationComplete ? durationSum : null,
    distanceComplete,
    durationComplete,
  };
}
