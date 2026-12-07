import {
  countItemSetProgress,
  resolveActiveWorkoutItemId,
  suggestNextIncompleteItemId,
  type WorkoutItemWithSets,
} from '@/features/workout/resolve-active-item';
import type { StrengthSet, WorkoutItem } from '@/domain/workout/schemas';
import { elapsedSecondsSince, formatDurationHms } from '@/utils/format-duration';

function item(partial: Partial<WorkoutItem> & Pick<WorkoutItem, 'id' | 'status'>): WorkoutItem {
  return {
    workoutSessionId: '00000000-0000-4000-8000-000000000099',
    exerciseId: '00000000-0000-4000-8000-000000000010',
    equipmentId: null,
    sourceTemplateItemId: null,
    logicalItemId: partial.id,
    exerciseNameSnapshot: 'Тест',
    loadKind: 'strength',
    muscleGroupsJson: null,
    equipmentSnapshotJson: null,
    planParamsJson: '{"kind":"strength","sets":2,"minReps":8,"maxReps":8,"weightKg":10,"restSeconds":90,"targetRir":null,"dumbbellWeightMode":null,"notes":null}',
    actualParamsJson: null,
    planSortOrder: 0,
    actualSortOrder: 0,
    addSource: 'FROM_PLAN',
    skipOrReplaceReason: null,
    comment: null,
    replacesItemId: null,
    createdAt: '2026-12-07T10:00:00.000Z',
    updatedAt: '2026-12-07T10:00:00.000Z',
    ...partial,
  };
}

function set(partial: Partial<StrengthSet> & Pick<StrengthSet, 'id' | 'status' | 'setIndex'>): StrengthSet {
  return {
    workoutItemId: '00000000-0000-4000-8000-000000000001',
    setType: 'WORKING',
    planWeightKg: 10,
    planMinReps: 8,
    planMaxReps: 8,
    actualWeightKg: 10,
    actualReps: 8,
    weightOrigin: partial.status === 'CONFIRMED' ? 'CONFIRMED' : 'FROM_PLAN',
    repsOrigin: partial.status === 'CONFIRMED' ? 'CONFIRMED' : 'FROM_PLAN',
    weightAccountingMode: 'PER_DUMBBELL',
    implementCount: 2,
    side: null,
    rir: null,
    rirIsFourPlus: false,
    subjectiveEffort: null,
    equipmentId: null,
    equipmentSnapshotJson: null,
    performedAt: partial.status === 'CONFIRMED' ? '2026-12-07T10:05:00.000Z' : null,
    comment: null,
    createdAt: '2026-12-07T10:00:00.000Z',
    updatedAt: '2026-12-07T10:00:00.000Z',
    ...partial,
  };
}

describe('выбор активной карточки упражнения', () => {
  const views: WorkoutItemWithSets[] = [
    {
      item: item({ id: '00000000-0000-4000-8000-000000000001', status: 'NOT_STARTED' }),
      cardio: null,
      cardioIntervals: [],
      sets: [
        set({ id: '00000000-0000-4000-8000-000000000101', setIndex: 1, status: 'PLANNED' }),
        set({ id: '00000000-0000-4000-8000-000000000102', setIndex: 2, status: 'PLANNED' }),
      ],
    },
    {
      item: item({ id: '00000000-0000-4000-8000-000000000002', status: 'IN_PROGRESS' }),
      cardio: null,
      cardioIntervals: [],
      sets: [
        set({ id: '00000000-0000-4000-8000-000000000201', setIndex: 1, status: 'CONFIRMED' }),
        set({ id: '00000000-0000-4000-8000-000000000202', setIndex: 2, status: 'PLANNED' }),
      ],
    },
  ];

  test('предпочитает сохранённый id без смены статусов', () => {
    expect(resolveActiveWorkoutItemId(views, '00000000-0000-4000-8000-000000000001')).toBe(
      '00000000-0000-4000-8000-000000000001',
    );
  });

  test('без предпочтения берёт IN_PROGRESS', () => {
    expect(resolveActiveWorkoutItemId(views, null)).toBe('00000000-0000-4000-8000-000000000002');
  });

  test('следующее незавершённое для навигации', () => {
    expect(suggestNextIncompleteItemId(views, '00000000-0000-4000-8000-000000000002')).toBe(
      '00000000-0000-4000-8000-000000000001',
    );
  });

  test('прогресс подходов', () => {
    expect(countItemSetProgress(views[1]!.sets)).toEqual({ confirmed: 1, planned: 2 });
  });
});

describe('формат продолжительности', () => {
  test('мм:сс и чч:мм:сс', () => {
    expect(formatDurationHms(75)).toBe('01:15');
    expect(formatDurationHms(3661)).toBe('1:01:01');
  });

  test('elapsed не отрицательный', () => {
    const started = '2026-12-07T10:00:00.000Z';
    expect(elapsedSecondsSince(started, Date.parse(started) - 5000)).toBe(0);
    expect(elapsedSecondsSince(started, Date.parse(started) + 15000)).toBe(15);
  });
});
