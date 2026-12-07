import {
  avgSpeedKmh,
  bikeAvgSpeedKmh,
  distanceFromPoolLengths,
  formatPaceMmSs,
  formatSpeedKmh,
  fullPoolLengthsFromDistance,
  sumSegmentTotals,
  swimPaceSecondsPer100m,
  swimmingActualParamsSchema,
  bikeActualParamsSchema,
  treadmillActualParamsSchema,
  treadmillPaceSecondsPerKm,
  type BikeActualParams,
  type SwimmingActualParams,
  type TreadmillActualParams,
} from '@/domain/workout/cardio-params';
import {
  buildCardioCompletionProgress,
  normalizeActualDistanceMeters,
  resolveCardioItemCompletionStatus,
} from '@/domain/workout/cardio-completion';
import { isCardioLoadKind } from '@/domain/exercises/constants';
import { resolvePreferredThumb } from '@/database/repositories/photo-thumbs-repository';

function swimActual(
  overrides: Partial<SwimmingActualParams> = {},
): SwimmingActualParams {
  return {
    kind: 'swimming',
    poolLengthMeters: 25,
    distanceInputMode: 'meters',
    poolLengths: null,
    distanceMeters: 500,
    durationSeconds: null,
    activeDurationSeconds: null,
    stroke: 'breaststroke',
    intensity: null,
    avgHeartRate: null,
    maxHeartRate: null,
    stopCount: null,
    comment: null,
    ...overrides,
  };
}

function bikeActual(overrides: Partial<BikeActualParams> = {}): BikeActualParams {
  return {
    kind: 'bike',
    distanceMeters: 5000,
    durationSeconds: 1200,
    resistanceLevel: 5,
    intensity: null,
    avgHeartRate: null,
    maxHeartRate: null,
    powerWatts: null,
    cadenceRpm: null,
    comment: null,
    ...overrides,
  };
}

function treadmillActual(
  overrides: Partial<TreadmillActualParams> = {},
): TreadmillActualParams {
  return {
    kind: 'treadmill',
    distanceMeters: 3000,
    durationSeconds: 1800,
    mode: 'walking',
    inclinePercent: null,
    intensity: null,
    avgHeartRate: null,
    maxHeartRate: null,
    caloriesFromMachine: null,
    comment: null,
    ...overrides,
  };
}

const swimPlan500 = JSON.stringify({
  kind: 'swimming',
  distanceMeters: 500,
  durationSeconds: null,
  poolLengthMeters: 25,
  stroke: 'breaststroke',
  targetIntensity: null,
  notes: null,
});

const swimPlan1200 = JSON.stringify({
  kind: 'swimming',
  distanceMeters: 1200,
  durationSeconds: null,
  poolLengthMeters: 25,
  stroke: 'breaststroke',
  targetIntensity: null,
  notes: null,
});

describe('расчёты кардио', () => {
  test('дорожки × длина бассейна', () => {
    expect(distanceFromPoolLengths(25, 24)).toBe(600);
    expect(distanceFromPoolLengths(25, 48)).toBe(1200);
    expect(distanceFromPoolLengths(50, 24)).toBe(1200);
  });

  test('некратная дистанция не выдаётся за точные дорожки', () => {
    expect(fullPoolLengthsFromDistance(25, 610)).toEqual({ fullLengths: 24, exact: false });
    expect(fullPoolLengthsFromDistance(25, 600)).toEqual({ fullLengths: 24, exact: true });
  });

  test('темп на 100 м и отсутствие данных', () => {
    expect(formatPaceMmSs(swimPaceSecondsPer100m(1200, 2400))).toBe('3:20');
    expect(swimPaceSecondsPer100m(1200, null)).toBeNull();
    expect(swimPaceSecondsPer100m(null, 2400)).toBeNull();
    expect(formatPaceMmSs(null)).toBeNull();
  });

  test('средняя скорость вело', () => {
    expect(formatSpeedKmh(bikeAvgSpeedKmh(18000, 45 * 60))).toBe('24');
    expect(bikeAvgSpeedKmh(18000, 0)).toBeNull();
    expect(bikeAvgSpeedKmh(null, 2700)).toBeNull();
  });

  test('беговая дорожка: 2,5 км / 30 мин → 5 км/ч и темп 12:00', () => {
    expect(formatSpeedKmh(avgSpeedKmh(2500, 30 * 60))).toBe('5');
    expect(formatPaceMmSs(treadmillPaceSecondsPerKm(2500, 30 * 60))).toBe('12:00');
    expect(treadmillPaceSecondsPerKm(null, 1800)).toBeNull();
    expect(avgSpeedKmh(2500, null)).toBeNull();
  });

  test('наклон 0 отличается от неизвестного', () => {
    expect(
      treadmillActualParamsSchema.safeParse({
        ...treadmillActual({ inclinePercent: 0 }),
      }).success,
    ).toBe(true);
    expect(
      treadmillActualParamsSchema.safeParse({
        ...treadmillActual({ distanceMeters: null, durationSeconds: null }),
      }).success,
    ).toBe(false);
  });

  test('isCardioLoadKind', () => {
    expect(isCardioLoadKind('swimming')).toBe(true);
    expect(isCardioLoadKind('bike')).toBe(true);
    expect(isCardioLoadKind('treadmill')).toBe(true);
    expect(isCardioLoadKind('strength')).toBe(false);
  });

  test('сумма сегментов с неполным временем', () => {
    const totals = sumSegmentTotals([
      { distanceMeters: 150, durationSeconds: 180 },
      { distanceMeters: 900, durationSeconds: null },
      { distanceMeters: 150, durationSeconds: 120 },
    ]);
    expect(totals.distanceMeters).toBe(1200);
    expect(totals.distanceComplete).toBe(true);
    expect(totals.durationSeconds).toBeNull();
    expect(totals.durationComplete).toBe(false);
  });

  test('валидация: нельзя пустой факт', () => {
    expect(
      swimmingActualParamsSchema.safeParse(swimActual({ distanceMeters: null })).success,
    ).toBe(false);
    expect(bikeActualParamsSchema.safeParse(bikeActual({ distanceMeters: null, durationSeconds: null })).success).toBe(
      false,
    );
  });

  test('активное время не больше общего', () => {
    expect(
      swimmingActualParamsSchema.safeParse(
        swimActual({ durationSeconds: 600, activeDurationSeconds: 700 }),
      ).success,
    ).toBe(false);
  });
});

describe('нормализация дистанции плавания', () => {
  test('fallback из дорожек если meters null', () => {
    expect(
      normalizeActualDistanceMeters(
        swimActual({
          distanceInputMode: 'lengths',
          poolLengths: 20,
          poolLengthMeters: 25,
          distanceMeters: null,
          durationSeconds: 600,
        }),
      ),
    ).toBe(500);
  });

  test('режим дорожек: длины важнее устаревших meters', () => {
    expect(
      normalizeActualDistanceMeters(
        swimActual({
          distanceInputMode: 'lengths',
          poolLengths: 19,
          poolLengthMeters: 25,
          distanceMeters: 500,
        }),
      ),
    ).toBe(475);
  });
});

describe('завершение кардио: плавание §11', () => {
  test('500 м / 20 × 25 м → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan500,
        actual: swimActual({
          distanceInputMode: 'lengths',
          poolLengths: 20,
          distanceMeters: 500,
        }),
      }),
    ).toBe('COMPLETED');
  });

  test('500 м / 10 × 50 м → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan500,
        actual: swimActual({
          distanceInputMode: 'lengths',
          poolLengthMeters: 50,
          poolLengths: 10,
          distanceMeters: 500,
        }),
      }),
    ).toBe('COMPLETED');
  });

  test('500 м / 24 × 25 м → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan500,
        actual: swimActual({
          distanceInputMode: 'lengths',
          poolLengths: 24,
          distanceMeters: 600,
        }),
      }),
    ).toBe('COMPLETED');
  });

  test('500 м / 18 × 25 м → PARTIAL', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan500,
        actual: swimActual({
          distanceInputMode: 'lengths',
          poolLengths: 18,
          distanceMeters: 450,
        }),
      }),
    ).toBe('PARTIAL');
  });

  test('500 м / 19 × 25 м → PARTIAL', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan500,
        actual: swimActual({
          distanceInputMode: 'lengths',
          poolLengths: 19,
          distanceMeters: 500,
        }),
      }),
    ).toBe('PARTIAL');
  });

  test('1200 м / 48 × 25 м → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan1200,
        actual: swimActual({
          distanceInputMode: 'lengths',
          poolLengths: 48,
          distanceMeters: 1200,
        }),
      }),
    ).toBe('COMPLETED');
  });

  test('1200 м / 24 × 50 м → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan1200,
        actual: swimActual({
          distanceInputMode: 'lengths',
          poolLengthMeters: 50,
          poolLengths: 24,
          distanceMeters: 1200,
        }),
      }),
    ).toBe('COMPLETED');
  });

  test('500 м / 500 м напрямую → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan500,
        actual: swimActual({ distanceMeters: 500 }),
      }),
    ).toBe('COMPLETED');
  });

  test('500 м / сумма сегментов 600 м → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan500,
        actual: swimActual({ distanceMeters: 600 }),
      }),
    ).toBe('COMPLETED');
  });

  test('20 м в режиме метров при плане 500 → PARTIAL', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan500,
        actual: swimActual({ distanceMeters: 20 }),
      }),
    ).toBe('PARTIAL');
  });

  test('дорожки без meters в JSON → COMPLETED через fallback', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan500,
        actual: swimActual({
          distanceInputMode: 'lengths',
          poolLengths: 20,
          distanceMeters: null,
          durationSeconds: 900,
        }),
      }),
    ).toBe('COMPLETED');
  });
});

describe('завершение кардио: вело §11', () => {
  const bikePlan5km = JSON.stringify({
    kind: 'bike',
    distanceMeters: 5000,
    durationSeconds: 1800,
    resistanceLevel: 5,
    targetIntensity: null,
    notes: null,
  });

  test('5 км / 18 км → COMPLETED (дистанция приоритетнее времени)', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: bikePlan5km,
        actual: bikeActual({ distanceMeters: 18000, durationSeconds: 900, resistanceLevel: 3 }),
      }),
    ).toBe('COMPLETED');
  });

  test('18 км / 18 км → COMPLETED', () => {
    const plan = JSON.stringify({
      kind: 'bike',
      distanceMeters: 18000,
      durationSeconds: 2700,
      resistanceLevel: 5,
      targetIntensity: null,
      notes: null,
    });
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: plan,
        actual: bikeActual({ distanceMeters: 18000, durationSeconds: 2700 }),
      }),
    ).toBe('COMPLETED');
  });

  test('18 км план / 15 км факт → PARTIAL', () => {
    const plan = JSON.stringify({
      kind: 'bike',
      distanceMeters: 18000,
      durationSeconds: 2700,
      resistanceLevel: 5,
      targetIntensity: null,
      notes: null,
    });
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: plan,
        actual: bikeActual({ distanceMeters: 15000, durationSeconds: 2700 }),
      }),
    ).toBe('PARTIAL');
  });

  test('20 минут план / 25 минут факт → COMPLETED по времени', () => {
    const plan = JSON.stringify({
      kind: 'bike',
      distanceMeters: null,
      durationSeconds: 1200,
      resistanceLevel: 5,
      targetIntensity: null,
      notes: null,
    });
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: plan,
        actual: bikeActual({ distanceMeters: null, durationSeconds: 1500 }),
      }),
    ).toBe('COMPLETED');
  });

  test('план 5 км сопротивление 5; факт 5 км сопротивление 3 → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: bikePlan5km,
        actual: bikeActual({ distanceMeters: 5000, resistanceLevel: 3 }),
      }),
    ).toBe('COMPLETED');
  });
});

describe('завершение кардио: беговая §11', () => {
  const plan3km = JSON.stringify({
    kind: 'treadmill',
    distanceMeters: 3000,
    durationSeconds: null,
    mode: 'walking',
    targetSpeedKmh: null,
    inclinePercent: null,
    targetIntensity: null,
    notes: null,
  });

  test('3 км / 3 км → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: plan3km,
        actual: treadmillActual({ distanceMeters: 3000 }),
      }),
    ).toBe('COMPLETED');
  });

  test('3 км / 3,5 км → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: plan3km,
        actual: treadmillActual({ distanceMeters: 3500 }),
      }),
    ).toBe('COMPLETED');
  });

  test('3 км / 2,5 км → PARTIAL', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: plan3km,
        actual: treadmillActual({ distanceMeters: 2500 }),
      }),
    ).toBe('PARTIAL');
  });

  test('30 минут / 35 минут → COMPLETED', () => {
    const plan = JSON.stringify({
      kind: 'treadmill',
      distanceMeters: null,
      durationSeconds: 1800,
      mode: 'walking',
      targetSpeedKmh: null,
      inclinePercent: 5,
      targetIntensity: null,
      notes: null,
    });
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: plan,
        actual: treadmillActual({
          distanceMeters: null,
          durationSeconds: 2100,
          inclinePercent: 2,
        }),
      }),
    ).toBe('COMPLETED');
  });
});

describe('свободное кардио и прогресс', () => {
  test('ADDED / freeForm: справочные 500 м не делают PARTIAL при 400 м', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'ADDED',
        planParamsJson: JSON.stringify({
          kind: 'swimming',
          distanceMeters: 500,
          durationSeconds: null,
          poolLengthMeters: 25,
          stroke: 'breaststroke',
          targetIntensity: null,
          notes: null,
          freeForm: true,
        }),
        actual: swimActual({ distanceMeters: 400 }),
      }),
    ).toBe('COMPLETED');
  });

  test('ADDED с устаревшим плейсхолдером 500 м / 19×25 → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'ADDED',
        planParamsJson: JSON.stringify({
          kind: 'swimming',
          distanceMeters: 500,
          durationSeconds: null,
          poolLengthMeters: 25,
          stroke: 'breaststroke',
          targetIntensity: null,
          notes: null,
          freeForm: true,
        }),
        actual: swimActual({
          distanceInputMode: 'lengths',
          poolLengths: 19,
          distanceMeters: 475,
        }),
      }),
    ).toBe('COMPLETED');
  });

  test('FREE bike 10 км при справочной рекомендации 18 км → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'ADDED',
        planParamsJson: JSON.stringify({
          kind: 'bike',
          distanceMeters: 18000,
          durationSeconds: 1800,
          resistanceLevel: 5,
          targetIntensity: null,
          notes: null,
          freeForm: true,
        }),
        actual: bikeActual({ distanceMeters: 10000, durationSeconds: 600 }),
      }),
    ).toBe('COMPLETED');
  });

  test('FREE treadmill 15 мин без цели → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'ADDED',
        planParamsJson: JSON.stringify({
          kind: 'treadmill',
          distanceMeters: null,
          durationSeconds: null,
          mode: 'walking',
          targetSpeedKmh: null,
          inclinePercent: null,
          targetIntensity: null,
          notes: null,
          freeForm: true,
        }),
        actual: treadmillActual({
          distanceMeters: null,
          durationSeconds: 15 * 60,
        }),
      }),
    ).toBe('COMPLETED');
  });

  test('freeForm без факта → PARTIAL', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'ADDED',
        planParamsJson: JSON.stringify({
          kind: 'bike',
          distanceMeters: null,
          durationSeconds: null,
          resistanceLevel: null,
          targetIntensity: null,
          notes: null,
          freeForm: true,
        }),
        actual: bikeActual({ distanceMeters: null, durationSeconds: null }),
      }),
    ).toBe('PARTIAL');
  });

  test('нет фактической дистанции при плане по дистанции → PARTIAL', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan500,
        actual: swimActual({ distanceMeters: null, poolLengths: null, durationSeconds: 600 }),
      }),
    ).toBe('PARTIAL');
  });

  test('процент выполнения может быть > 100', () => {
    const progress = buildCardioCompletionProgress({
      planParamsJson: swimPlan500,
      actual: swimActual({ distanceMeters: 600 }),
    });
    expect(progress.completionPercent).toBe(120);
    expect(progress.primaryMetric).toBe('distance');
  });
});

describe('миниатюры: приоритет оборудования', () => {
  test('оборудование важнее упражнения', () => {
    const preferred = resolvePreferredThumb({
      equipment: { relativePath: 'photos/equipment/a.jpg', photoCount: 2 },
      exercise: { relativePath: 'photos/exercises/b.jpg', photoCount: 3 },
    });
    expect(preferred.relativePath).toBe('photos/equipment/a.jpg');
    expect(preferred.photoCount).toBe(5);
  });

  test('fallback на упражнение', () => {
    const preferred = resolvePreferredThumb({
      equipment: { relativePath: null, photoCount: 0 },
      exercise: { relativePath: 'photos/exercises/b.jpg', photoCount: 1 },
    });
    expect(preferred.relativePath).toBe('photos/exercises/b.jpg');
  });
});
