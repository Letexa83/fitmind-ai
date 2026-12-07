import {
  emptyReadinessDraft,
  readinessDraftFromLog,
  readinessLogSchema,
  readinessPreHandledFlagKey,
  readinessPostHandledFlagKey,
} from '@/domain/workout/readiness';
import { resolveCompletionStatus } from '@/domain/workout/lifecycle';

describe('этап 4.5 — readiness и завершение', () => {
  test('пустой draft не подставляет средние значения', () => {
    const draft = emptyReadinessDraft();
    expect(draft.sleepHours).toBeNull();
    expect(draft.sleepQuality).toBeNull();
    expect(draft.energyLevel).toBeNull();
    expect(draft.muscleFatigue).toBeNull();
    expect(draft.hasPain).toBeNull();
    expect(draft.overallFeeling).toBeNull();
    expect(draft.painLocation).toBe('');
    expect(draft.comment).toBe('');
  });

  test('hasPain null отличается от явного false', () => {
    const fromNull = readinessDraftFromLog(null);
    expect(fromNull.hasPain).toBeNull();

    const parsed = readinessLogSchema.parse({
      id: '11111111-1111-4111-8111-111111111111',
      workoutSessionId: '22222222-2222-4222-8222-222222222222',
      phase: 'PRE',
      sleepHours: null,
      sleepQuality: null,
      energyLevel: 3,
      muscleFatigue: null,
      hasPain: false,
      painLocation: null,
      overallFeeling: null,
      comment: null,
      createdAt: '2026-12-07T10:00:00.000Z',
      updatedAt: '2026-12-07T10:00:00.000Z',
    });
    expect(parsed.hasPain).toBe(false);
    expect(readinessDraftFromLog(parsed).hasPain).toBe(false);
  });

  test('ключи handled PRE/POST стабильны для сессии', () => {
    const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    expect(readinessPreHandledFlagKey(id)).toBe(`readiness.pre.handled.${id}`);
    expect(readinessPostHandledFlagKey(id)).toBe(`readiness.post.handled.${id}`);
  });

  test('MANUAL без плана завершается полностью при наличии факта', () => {
    expect(
      resolveCompletionStatus({
        source: 'MANUAL',
        hasConfirmedResults: true,
        plannedItemCount: 0,
        completedPlannedCount: 0,
        partialOrSkippedPlannedCount: 0,
      }),
    ).toBe('COMPLETED');
  });

  test('частичное завершение не считается провалом статуса', () => {
    expect(
      resolveCompletionStatus({
        source: 'SCHEDULED',
        hasConfirmedResults: true,
        plannedItemCount: 4,
        completedPlannedCount: 2,
        partialOrSkippedPlannedCount: 2,
      }),
    ).toBe('PARTIALLY_COMPLETED');
  });
});
