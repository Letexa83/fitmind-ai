import type { Exercise } from '@/domain/exercises/schemas';
import type { SwimStroke, TreadmillMode } from '@/domain/programs/constants';
import {
  planLoadParamsSchema,
  type PlanLoadParams,
} from '@/domain/programs/load-params';
import { parseDecimalInput } from '@/utils/number-input';

export type PlanParamForm = {
  sets: string;
  minReps: string;
  maxReps: string;
  weightKg: string;
  /** Пусто = как в программе; иначе секунды. */
  restSeconds: string;
  warmupRestSeconds: string;
  /** inherit | on | off */
  autoStartRest: 'inherit' | 'on' | 'off';
  distanceMeters: string;
  poolLengthMeters: string;
  stroke: SwimStroke;
  durationMinutes: string;
  resistanceLevel: string;
  bikeDistanceMeters: string;
  treadmillDistanceKm: string;
  treadmillMode: TreadmillMode;
  treadmillIncline: string;
  treadmillTargetSpeed: string;
};

export function emptyPlanParamForm(exercise: Exercise): PlanParamForm {
  return {
    sets: '3',
    minReps: '8',
    maxReps: '12',
    weightKg: '',
    restSeconds: '',
    warmupRestSeconds: '',
    autoStartRest: 'inherit',
    distanceMeters: exercise.loadKind === 'swimming' ? '500' : '5000',
    poolLengthMeters: '25',
    stroke: 'breaststroke',
    durationMinutes: '20',
    resistanceLevel: '5',
    bikeDistanceMeters: '5000',
    treadmillDistanceKm: '2,5',
    treadmillMode: 'walking',
    treadmillIncline: '',
    treadmillTargetSpeed: '',
  };
}

export function planParamFormFromParams(params: PlanLoadParams): PlanParamForm {
  if (params.kind === 'strength') {
    return {
      ...emptyPlanParamForm({ loadKind: 'strength' } as Exercise),
      sets: String(params.sets),
      minReps: String(params.minReps),
      maxReps: String(params.maxReps),
      weightKg: params.weightKg === null ? '' : String(params.weightKg).replace('.', ','),
      restSeconds: params.restSeconds !== null && params.restSeconds > 0 ? String(params.restSeconds) : '',
      warmupRestSeconds:
        params.warmupRestSeconds != null && params.warmupRestSeconds > 0
          ? String(params.warmupRestSeconds)
          : '',
      autoStartRest:
        params.autoStartRestTimer === true
          ? 'on'
          : params.autoStartRestTimer === false
            ? 'off'
            : 'inherit',
    };
  }
  if (params.kind === 'swimming') {
    return {
      ...emptyPlanParamForm({ loadKind: 'swimming' } as Exercise),
      distanceMeters: String(params.distanceMeters),
      poolLengthMeters: String(params.poolLengthMeters),
      stroke: params.stroke,
    };
  }
  if (params.kind === 'treadmill') {
    return {
      ...emptyPlanParamForm({ loadKind: 'treadmill' } as Exercise),
      durationMinutes:
        params.durationSeconds != null
          ? String(Math.max(1, Math.round(params.durationSeconds / 60)))
          : '',
      treadmillDistanceKm:
        params.distanceMeters != null
          ? String(params.distanceMeters / 1000).replace('.', ',')
          : '',
      treadmillMode: params.mode,
      treadmillIncline:
        params.inclinePercent != null ? String(params.inclinePercent).replace('.', ',') : '',
      treadmillTargetSpeed:
        params.targetSpeedKmh != null ? String(params.targetSpeedKmh).replace('.', ',') : '',
    };
  }
  return {
    ...emptyPlanParamForm({ loadKind: 'bike' } as Exercise),
    bikeDistanceMeters:
      params.distanceMeters != null ? String(params.distanceMeters) : '',
    durationMinutes:
      params.durationSeconds != null
        ? String(Math.max(1, Math.round(params.durationSeconds / 60)))
        : '',
    resistanceLevel:
      params.resistanceLevel != null ? String(params.resistanceLevel) : '5',
  };
}

export function buildPlanParams(exercise: Exercise, form: PlanParamForm): PlanLoadParams {
  if (exercise.loadKind === 'swimming') {
    return planLoadParamsSchema.parse({
      kind: 'swimming',
      distanceMeters: parseRequiredInt(form.distanceMeters, 'Дистанция', 1, 20000),
      durationSeconds: null,
      poolLengthMeters: parseRequiredInt(form.poolLengthMeters, 'Длина бассейна', 1, 100),
      stroke: form.stroke,
      targetIntensity: null,
      notes: null,
    });
  }
  if (exercise.loadKind === 'bike') {
    const minutes = parseRequiredInt(form.durationMinutes, 'Длительность', 1, 300);
    return planLoadParamsSchema.parse({
      kind: 'bike',
      distanceMeters: parseRequiredInt(form.bikeDistanceMeters, 'Дистанция', 1, 500000),
      durationSeconds: minutes * 60,
      resistanceLevel: parseRequiredInt(form.resistanceLevel, 'Уровень нагрузки', 1, 40),
      targetIntensity: null,
      notes: null,
    });
  }
  if (exercise.loadKind === 'treadmill') {
    const durationText = form.durationMinutes.trim();
    const durationSeconds =
      durationText.length > 0
        ? parseRequiredInt(form.durationMinutes, 'Длительность', 1, 300) * 60
        : null;
    const distanceText = form.treadmillDistanceKm.trim();
    let distanceMeters: number | null = null;
    if (distanceText.length > 0) {
      const km = parseDecimalInput(distanceText);
      if (km === null || km <= 0 || km > 500) {
        throw new Error('Дистанция: число км больше 0.');
      }
      distanceMeters = Math.round(km * 1000);
    }
    let inclinePercent: number | null = null;
    if (form.treadmillIncline.trim().length > 0) {
      inclinePercent = parseDecimalInput(form.treadmillIncline);
      if (inclinePercent === null || inclinePercent < -30 || inclinePercent > 40) {
        throw new Error('Наклон: от −30 до 40 %.');
      }
    }
    let targetSpeedKmh: number | null = null;
    if (form.treadmillTargetSpeed.trim().length > 0) {
      targetSpeedKmh = parseDecimalInput(form.treadmillTargetSpeed);
      if (targetSpeedKmh === null || targetSpeedKmh < 0 || targetSpeedKmh > 40) {
        throw new Error('Скорость: от 0 до 40 км/ч.');
      }
    }
    return planLoadParamsSchema.parse({
      kind: 'treadmill',
      distanceMeters,
      durationSeconds,
      mode: form.treadmillMode,
      targetSpeedKmh,
      inclinePercent,
      targetIntensity: null,
      notes: null,
    });
  }

  const weightText = form.weightKg.trim();
  let weightKg: number | null = null;
  if (weightText.length > 0) {
    const parsed = parseDecimalInput(weightText);
    if (parsed === null || parsed < 0 || parsed > 1000) {
      throw new Error('Вес: число от 0 до 1000.');
    }
    weightKg = parsed;
  }

  const restText = form.restSeconds.trim();
  let restSeconds: number | null = null;
  if (restText.length > 0) {
    restSeconds = parseRequiredInt(form.restSeconds, 'Отдых после рабочего', 15, 3600);
  }

  const warmupText = form.warmupRestSeconds.trim();
  let warmupRestSeconds: number | null = null;
  if (warmupText.length > 0) {
    warmupRestSeconds = parseRequiredInt(
      form.warmupRestSeconds,
      'Отдых после разминки',
      15,
      3600,
    );
  }

  return planLoadParamsSchema.parse({
    kind: 'strength',
    sets: parseRequiredInt(form.sets, 'Подходы', 1, 30),
    minReps: parseRequiredInt(form.minReps, 'Повторения от', 1, 200),
    maxReps: parseRequiredInt(form.maxReps, 'Повторения до', 1, 200),
    weightKg,
    restSeconds,
    warmupRestSeconds,
    autoStartRestTimer:
      form.autoStartRest === 'inherit' ? null : form.autoStartRest === 'on',
    targetRir: null,
    dumbbellWeightMode: exercise.category === 'dumbbells' ? exercise.dumbbellWeightMode : null,
    notes: null,
  });
}

function parseRequiredInt(value: string, label: string, min: number, max: number): number {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${label}: укажите целое число.`);
  }
  const parsed = Number(trimmed);
  if (parsed < min || parsed > max) {
    throw new Error(`${label}: допустимо от ${min} до ${max}.`);
  }
  return parsed;
}
