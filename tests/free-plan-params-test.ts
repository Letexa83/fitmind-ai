import { freeFormPlanParamsJson, hasActivePlanGoals } from '@/domain/workout/free-plan-params';
import { planLoadParamsSchema } from '@/domain/programs/load-params';
import {
  buildCardioCompletionProgress,
  resolveCardioItemCompletionStatus,
} from '@/domain/workout/cardio-completion';

const hints = {
  dumbbellWeightMode: null as 'per_dumbbell' | 'pair_total' | null,
  preferredPoolLengthMeters: 25,
  preferredSwimStroke: 'breaststroke',
};

function swimActual(distanceMeters: number | null) {
  return {
    kind: 'swimming' as const,
    poolLengthMeters: 25,
    distanceInputMode: 'meters' as const,
    poolLengths: null,
    distanceMeters,
    durationSeconds: null,
    activeDurationSeconds: null,
    stroke: 'breaststroke' as const,
    intensity: null,
    avgHeartRate: null,
    maxHeartRate: null,
    stopCount: null,
    comment: null,
  };
}

function bikeActual(distanceMeters: number) {
  return {
    kind: 'bike' as const,
    distanceMeters,
    durationSeconds: 600,
    resistanceLevel: null,
    intensity: null,
    avgHeartRate: null,
    maxHeartRate: null,
    powerWatts: null,
    cadenceRpm: null,
    comment: null,
  };
}

function treadmillActual(durationSeconds: number) {
  return {
    kind: 'treadmill' as const,
    distanceMeters: null,
    durationSeconds,
    mode: 'walking' as const,
    inclinePercent: null,
    intensity: null,
    avgHeartRate: null,
    maxHeartRate: null,
    caloriesFromMachine: null,
    comment: null,
  };
}

/** Логика силы из completeWorkoutItem для freeForm / ADDED. */
function resolveStrengthFreeFormStatus(confirmedWorking: number): 'COMPLETED' | 'PARTIAL' {
  return confirmedWorking > 0 ? 'COMPLETED' : 'PARTIAL';
}

describe('freeForm plan params — без фиктивных целей', () => {
  test('плавание / вело / дорожка / сила: freeForm без дистанций и длительностей', () => {
    for (const kind of ['swimming', 'bike', 'treadmill', 'strength'] as const) {
      const json = freeFormPlanParamsJson(kind, hints);
      const parsed = planLoadParamsSchema.parse(JSON.parse(json));
      expect(parsed.freeForm).toBe(true);
      if (parsed.kind !== 'strength') {
        expect(parsed.distanceMeters).toBeNull();
        expect(parsed.durationSeconds).toBeNull();
      } else {
        expect(parsed.sets).toBe(0);
      }
      expect(hasActivePlanGoals(json)).toBe(false);
    }
  });

  test('FREE: плавание 400 м при справочной рекомендации 500 м → COMPLETED', () => {
    const plan = freeFormPlanParamsJson('swimming', hints);
    // Старый баг записывал 500; freeForm + факт → COMPLETED.
    const legacy = JSON.stringify({
      ...JSON.parse(plan),
      distanceMeters: 500,
      freeForm: true,
    });
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'ADDED',
        planParamsJson: legacy,
        actual: swimActual(400),
      }),
    ).toBe('COMPLETED');
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'ADDED',
        planParamsJson: plan,
        actual: swimActual(400),
      }),
    ).toBe('COMPLETED');
  });

  test('FREE: велотренажёр 10 км при справочной рекомендации 18 км → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'ADDED',
        planParamsJson: JSON.stringify({
          kind: 'bike',
          distanceMeters: 18000,
          durationSeconds: null,
          resistanceLevel: null,
          targetIntensity: null,
          notes: null,
          freeForm: true,
        }),
        actual: bikeActual(10000),
      }),
    ).toBe('COMPLETED');
  });

  test('FREE: беговая дорожка 15 минут → COMPLETED', () => {
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'ADDED',
        planParamsJson: freeFormPlanParamsJson('treadmill', hints),
        actual: treadmillActual(15 * 60),
      }),
    ).toBe('COMPLETED');
  });

  test('FREE: два подтверждённых силовых подхода при рекомендации четыре → COMPLETED', () => {
    expect(resolveStrengthFreeFormStatus(2)).toBe('COMPLETED');
    const plan = freeFormPlanParamsJson('strength', hints);
    expect(hasActivePlanGoals(plan)).toBe(false);
    expect(JSON.parse(plan).sets).toBe(0);
  });

  test('FREE: отсутствие подтверждённых результатов не позволяет считать выполненным', () => {
    expect(resolveStrengthFreeFormStatus(0)).toBe('PARTIAL');
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'ADDED',
        planParamsJson: freeFormPlanParamsJson('swimming', hints),
        actual: swimActual(null),
      }),
    ).toBe('PARTIAL');
  });

  test('SCHEDULED: план 500 м, факт 400 м → PARTIAL; 500+ → COMPLETED', () => {
    const plan = JSON.stringify({
      kind: 'swimming',
      distanceMeters: 500,
      durationSeconds: null,
      poolLengthMeters: 25,
      stroke: 'breaststroke',
      targetIntensity: null,
      notes: null,
    });
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: plan,
        actual: swimActual(400),
      }),
    ).toBe('PARTIAL');
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: plan,
        actual: swimActual(500),
      }),
    ).toBe('COMPLETED');
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'FROM_PLAN',
        planParamsJson: plan,
        actual: swimActual(600),
      }),
    ).toBe('COMPLETED');
  });

  test('ADDED: отсутствие фиктивного плана в новых параметрах', () => {
    const json = freeFormPlanParamsJson('swimming', hints);
    expect(hasActivePlanGoals(json)).toBe(false);
    expect(JSON.parse(json).distanceMeters).toBeNull();
  });

  test('REPLACEMENT: FROM_PLAN сохраняет сравнение с исходным планом', () => {
    const plan = JSON.stringify({
      kind: 'swimming',
      distanceMeters: 500,
      durationSeconds: null,
      poolLengthMeters: 25,
      stroke: 'breaststroke',
      targetIntensity: null,
      notes: null,
    });
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'REPLACEMENT',
        planParamsJson: plan,
        actual: swimActual(400),
      }),
    ).toBe('PARTIAL');
    expect(
      resolveCardioItemCompletionStatus({
        addSource: 'REPLACEMENT',
        planParamsJson: plan,
        actual: swimActual(500),
      }),
    ).toBe('COMPLETED');
  });

  test('MANUAL: freeForm без фиктивных целей', () => {
    for (const kind of ['swimming', 'bike', 'treadmill', 'strength'] as const) {
      expect(hasActivePlanGoals(freeFormPlanParamsJson(kind, hints))).toBe(false);
    }
  });

  test('прогресс UI для freeForm не показывает % плана', () => {
    const progress = buildCardioCompletionProgress({
      planParamsJson: freeFormPlanParamsJson('swimming', hints),
      actual: swimActual(400),
    });
    expect(progress.primaryMetric).toBe('none');
    expect(progress.completionPercent).toBeNull();
    expect(progress.planDistanceMeters).toBeNull();
  });
});
