import {
  countFullyCompletedExercises,
  partitionSessionExercises,
  resolveUserFacingExerciseStatus,
} from '@/features/workout/resolve-exercise-item-status';
import {
  resolveActiveWorkoutItemId,
  suggestNextIncompleteItemId,
  type WorkoutItemWithSets,
} from '@/features/workout/resolve-active-item';
import type { StrengthSet, WorkoutItem } from '@/domain/workout/schemas';
import { EXERCISE_STATUS_COLOR } from '@/theme/workout-item-status';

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
    planParamsJson:
      '{"kind":"strength","sets":4,"minReps":8,"maxReps":8,"weightKg":10,"restSeconds":90,"targetRir":null,"dumbbellWeightMode":null,"notes":null}',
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

function set(
  partial: Partial<StrengthSet> & Pick<StrengthSet, 'id' | 'status' | 'setIndex'>,
): StrengthSet {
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

function view(input: {
  item: WorkoutItem;
  sets: StrengthSet[];
}): WorkoutItemWithSets {
  return {
    item: input.item,
    sets: input.sets,
    cardio: null,
    cardioIntervals: [],
  };
}

describe('пользовательский статус упражнения сессии', () => {
  test('выбранное незавершённое = ACTIVE', () => {
    expect(
      resolveUserFacingExerciseStatus({
        item: item({ id: 'a', status: 'IN_PROGRESS' }),
        sets: [set({ id: 's1', setIndex: 1, status: 'CONFIRMED' })],
        isActive: true,
      }),
    ).toBe('ACTIVE');
  });

  test('начатое, но не выбранное = PAUSED, не PARTIAL', () => {
    expect(
      resolveUserFacingExerciseStatus({
        item: item({ id: 'a', status: 'IN_PROGRESS' }),
        sets: [
          set({ id: 's1', setIndex: 1, status: 'CONFIRMED' }),
          set({ id: 's2', setIndex: 2, status: 'PLANNED' }),
        ],
        isActive: false,
      }),
    ).toBe('PAUSED');
  });

  test('явное PARTIAL отличается от PAUSED', () => {
    expect(
      resolveUserFacingExerciseStatus({
        item: item({ id: 'a', status: 'PARTIAL' }),
        sets: [
          set({ id: 's1', setIndex: 1, status: 'CONFIRMED' }),
          set({ id: 's2', setIndex: 2, status: 'PLANNED' }),
        ],
        isActive: false,
      }),
    ).toBe('PARTIAL');
  });

  test('NOT_STARTED с подтверждёнными подходами отображается как PAUSED', () => {
    expect(
      resolveUserFacingExerciseStatus({
        item: item({ id: 'a', status: 'NOT_STARTED' }),
        sets: [set({ id: 's1', setIndex: 1, status: 'CONFIRMED' })],
        isActive: false,
      }),
    ).toBe('PAUSED');
  });

  test('цвета статусов упражнений централизованы', () => {
    expect(EXERCISE_STATUS_COLOR.ACTIVE).toBe('#3B82F6');
    expect(EXERCISE_STATUS_COLOR.PAUSED).toBe('#F59E0B');
    expect(EXERCISE_STATUS_COLOR.NOT_STARTED).toBe('#94A3B8');
    expect(EXERCISE_STATUS_COLOR.COMPLETED).toBe('#22C55E');
    expect(EXERCISE_STATUS_COLOR.PARTIAL).toBe('#FBBF24');
    expect(EXERCISE_STATUS_COLOR.SKIPPED).toBe('#64748B');
    expect(EXERCISE_STATUS_COLOR.REPLACED).toBe('#FB923C');
  });
});

describe('разделение списка упражнений сессии', () => {
  const views: WorkoutItemWithSets[] = [
    view({
      item: item({ id: '00000000-0000-4000-8000-000000000001', status: 'COMPLETED', planSortOrder: 0 }),
      sets: [
        set({ id: 'c1', setIndex: 1, status: 'CONFIRMED' }),
        set({ id: 'c2', setIndex: 2, status: 'CONFIRMED' }),
      ],
    }),
    view({
      item: item({
        id: '00000000-0000-4000-8000-000000000002',
        status: 'IN_PROGRESS',
        planSortOrder: 1,
      }),
      sets: [
        set({ id: 'p1', setIndex: 1, status: 'CONFIRMED' }),
        set({ id: 'p2', setIndex: 2, status: 'PLANNED' }),
      ],
    }),
    view({
      item: item({
        id: '00000000-0000-4000-8000-000000000003',
        status: 'NOT_STARTED',
        planSortOrder: 2,
      }),
      sets: [set({ id: 'n1', setIndex: 1, status: 'PLANNED' })],
    }),
    view({
      item: item({ id: '00000000-0000-4000-8000-000000000004', status: 'SKIPPED', planSortOrder: 3 }),
      sets: [],
    }),
    view({
      item: item({ id: '00000000-0000-4000-8000-000000000005', status: 'PARTIAL', planSortOrder: 4 }),
      sets: [set({ id: 'x1', setIndex: 1, status: 'CONFIRMED' })],
    }),
    view({
      item: item({
        id: '00000000-0000-4000-8000-000000000006',
        status: 'REPLACED',
        planSortOrder: 5,
      }),
      sets: [],
    }),
    view({
      item: item({
        id: '00000000-0000-4000-8000-000000000007',
        status: 'NOT_STARTED',
        planSortOrder: 6,
      }),
      sets: [set({ id: 'n2', setIndex: 1, status: 'PLANNED' })],
    }),
  ];

  test('скрывает COMPLETED/PARTIAL/SKIPPED/REPLACED; paused выше notStarted', () => {
    const parts = partitionSessionExercises(views, '00000000-0000-4000-8000-000000000002');
    expect(parts.active?.item.id).toBe('00000000-0000-4000-8000-000000000002');
    expect(parts.paused.map((v) => v.item.id)).toEqual([]);
    expect(parts.notStarted.map((v) => v.item.id)).toEqual([
      '00000000-0000-4000-8000-000000000003',
      '00000000-0000-4000-8000-000000000007',
    ]);
    expect(parts.hidden.map((v) => v.item.id)).toEqual([
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000004',
      '00000000-0000-4000-8000-000000000005',
      '00000000-0000-4000-8000-000000000006',
    ]);
  });

  test('при другом активном IN_PROGRESS уходит в paused с сохранением порядка', () => {
    const parts = partitionSessionExercises(views, '00000000-0000-4000-8000-000000000003');
    expect(parts.paused.map((v) => v.item.id)).toEqual([
      '00000000-0000-4000-8000-000000000002',
    ]);
    expect(parts.notStarted.map((v) => v.item.id)).toEqual([
      '00000000-0000-4000-8000-000000000007',
    ]);
  });

  test('прогресс считает только COMPLETED; hidden не влияет на числитель', () => {
    expect(countFullyCompletedExercises(views)).toBe(1);
  });

  test('автовыбор не раскрывает завершённые без предпочтения', () => {
    expect(resolveActiveWorkoutItemId(views, null)).toBe(
      '00000000-0000-4000-8000-000000000002',
    );
  });

  test('после последнего незавершённого next = null (не автораскрывает completed)', () => {
    const onlyOneWorking: WorkoutItemWithSets[] = [
      views[0]!,
      view({
        item: item({ id: '00000000-0000-4000-8000-000000000002', status: 'IN_PROGRESS' }),
        sets: [set({ id: 'p1', setIndex: 1, status: 'CONFIRMED' })],
      }),
      views[3]!,
    ];
    expect(
      suggestNextIncompleteItemId(onlyOneWorking, '00000000-0000-4000-8000-000000000002'),
    ).toBeNull();
  });

  test('предпочтение на completed допускается для явного просмотра', () => {
    expect(
      resolveActiveWorkoutItemId(views, '00000000-0000-4000-8000-000000000001'),
    ).toBe('00000000-0000-4000-8000-000000000001');
  });
});
