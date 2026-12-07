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
} from '@/domain/workout/cardio-params';
import { resolveCardioItemCompletionStatus } from '@/domain/workout/cardio-completion';
import { isCardioLoadKind } from '@/domain/exercises/constants';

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
        kind: 'treadmill',
        distanceMeters: 2500,
        durationSeconds: 1800,
        mode: 'walking',
        inclinePercent: 0,
        intensity: null,
        avgHeartRate: null,
        maxHeartRate: null,
        caloriesFromMachine: null,
        comment: null,
      }).success,
    ).toBe(true);
    expect(
      treadmillActualParamsSchema.safeParse({
        kind: 'treadmill',
        distanceMeters: 2500,
        durationSeconds: null,
        mode: 'running',
        inclinePercent: null,
        intensity: null,
        avgHeartRate: null,
        maxHeartRate: null,
        caloriesFromMachine: null,
        comment: null,
      }).success,
    ).toBe(true);
    expect(
      treadmillActualParamsSchema.safeParse({
        kind: 'treadmill',
        distanceMeters: null,
        durationSeconds: null,
        mode: 'walking',
        inclinePercent: 0,
        intensity: null,
        avgHeartRate: null,
        maxHeartRate: null,
        caloriesFromMachine: null,
        comment: null,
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
      swimmingActualParamsSchema.safeParse({
        kind: 'swimming',
        poolLengthMeters: 25,
        distanceInputMode: 'meters',
        poolLengths: null,
        distanceMeters: null,
        durationSeconds: null,
        activeDurationSeconds: null,
        stroke: null,
        intensity: null,
        avgHeartRate: null,
        maxHeartRate: null,
        stopCount: null,
        comment: null,
      }).success,
    ).toBe(false);

    expect(
      bikeActualParamsSchema.safeParse({
        kind: 'bike',
        distanceMeters: null,
        durationSeconds: null,
        resistanceLevel: 5,
        intensity: null,
        avgHeartRate: null,
        maxHeartRate: null,
        powerWatts: null,
        cadenceRpm: null,
        comment: null,
      }).success,
    ).toBe(false);
  });

  test('активное время не больше общего', () => {
    expect(
      swimmingActualParamsSchema.safeParse({
        kind: 'swimming',
        poolLengthMeters: 25,
        distanceInputMode: 'meters',
        poolLengths: null,
        distanceMeters: 500,
        durationSeconds: 600,
        activeDurationSeconds: 700,
        stroke: 'breaststroke',
        intensity: null,
        avgHeartRate: null,
        maxHeartRate: null,
        stopCount: null,
        comment: null,
      }).success,
    ).toBe(false);
  });
});

describe('завершение кардио относительно плана', () => {
  const swimPlan = JSON.stringify({
    kind: 'swimming',
    distanceMeters: 1200,
    durationSeconds: null,
    poolLengthMeters: 25,
    stroke: 'breaststroke',
    targetIntensity: null,
    notes: null,
  });

  test('факт меньше плана → PARTIAL', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan,
        actual: {
          kind: 'swimming',
          poolLengthMeters: 25,
          distanceInputMode: 'meters',
          poolLengths: null,
          distanceMeters: 800,
          durationSeconds: 1800,
          activeDurationSeconds: null,
          stroke: 'breaststroke',
          intensity: null,
          avgHeartRate: null,
          maxHeartRate: null,
          stopCount: null,
          comment: null,
        },
      }),
    ).toBe('PARTIAL');
  });

  test('факт равен плану → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: swimPlan,
        actual: {
          kind: 'swimming',
          poolLengthMeters: 25,
          distanceInputMode: 'meters',
          poolLengths: 48,
          distanceMeters: 1200,
          durationSeconds: 2400,
          activeDurationSeconds: null,
          stroke: 'breaststroke',
          intensity: null,
          avgHeartRate: null,
          maxHeartRate: null,
          stopCount: null,
          comment: null,
        },
      }),
    ).toBe('COMPLETED');
  });

  test('свободный блок без плана → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'ADDED',
        planParamsJson: swimPlan,
        actual: {
          kind: 'swimming',
          poolLengthMeters: 25,
          distanceInputMode: 'meters',
          poolLengths: null,
          distanceMeters: 300,
          durationSeconds: null,
          activeDurationSeconds: null,
          stroke: null,
          intensity: null,
          avgHeartRate: null,
          maxHeartRate: null,
          stopCount: null,
          comment: null,
        },
      }),
    ).toBe('COMPLETED');
  });

  test('вело: другое сопротивление не делает PARTIAL при полной длительности', () => {
    const bikePlan = JSON.stringify({
      kind: 'bike',
      distanceMeters: 20000,
      durationSeconds: 1200,
      resistanceLevel: 5,
      targetIntensity: null,
      notes: null,
    });
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: bikePlan,
        actual: {
          kind: 'bike',
          distanceMeters: 18000,
          durationSeconds: 1200,
          resistanceLevel: 4,
          intensity: null,
          avgHeartRate: null,
          maxHeartRate: null,
          powerWatts: null,
          cadenceRpm: null,
          comment: null,
        },
      }),
    ).toBe('COMPLETED');
  });

  test('беговая: другой наклон не делает PARTIAL при полной длительности', () => {
    const plan = JSON.stringify({
      kind: 'treadmill',
      distanceMeters: 2500,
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
        actual: {
          kind: 'treadmill',
          distanceMeters: 2500,
          durationSeconds: 1800,
          mode: 'walking',
          inclinePercent: 3,
          intensity: null,
          avgHeartRate: null,
          maxHeartRate: null,
          caloriesFromMachine: null,
          comment: null,
        },
      }),
    ).toBe('COMPLETED');
  });
});
