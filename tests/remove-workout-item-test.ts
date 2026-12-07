import {
  canHardRemoveWorkoutItem,
  removeWorkoutItemWarning,
} from '@/features/workout/remove-workout-item';

describe('удаление упражнения из сессии', () => {
  test('PLANNED кардио не блокирует удаление планового без факта', () => {
    expect(
      canHardRemoveWorkoutItem({
        addSource: 'FROM_PLAN',
        itemStatus: 'NOT_STARTED',
        hasConfirmedStrength: false,
        hasConfirmedCardio: false,
      }),
    ).toBe(true);
  });

  test('подтверждённый плановый факт блокирует hard-delete', () => {
    expect(
      canHardRemoveWorkoutItem({
        addSource: 'FROM_PLAN',
        itemStatus: 'IN_PROGRESS',
        hasConfirmedStrength: false,
        hasConfirmedCardio: true,
      }),
    ).toBe(false);
  });

  test('ADDED можно удалить даже после подтверждения кардио', () => {
    expect(
      canHardRemoveWorkoutItem({
        addSource: 'ADDED',
        itemStatus: 'IN_PROGRESS',
        hasConfirmedStrength: false,
        hasConfirmedCardio: true,
      }),
    ).toBe(true);
  });

  test('REPLACED нельзя удалить', () => {
    expect(
      canHardRemoveWorkoutItem({
        addSource: 'ADDED',
        itemStatus: 'REPLACED',
        hasConfirmedStrength: false,
        hasConfirmedCardio: false,
      }),
    ).toBe(false);
  });

  test('текст предупреждения различает черновик и факт', () => {
    const draft = removeWorkoutItemWarning({
      addSource: 'ADDED',
      hasConfirmedStrength: false,
      hasConfirmedCardio: false,
      exerciseName: 'Плавание',
    });
    expect(draft.message).toContain('Черновая кардиосессия');

    const confirmed = removeWorkoutItemWarning({
      addSource: 'ADDED',
      hasConfirmedStrength: false,
      hasConfirmedCardio: true,
      exerciseName: 'Плавание',
    });
    expect(confirmed.title).toContain('результатом');
  });
});
