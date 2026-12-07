import {
  applyCategoryToDraft,
  createEmptyExerciseDraft,
  exerciseFromDraft,
  exerciseToDraft,
} from '@/features/exercises/exercise-draft';
import {
  assertUniqueExerciseIconKeys,
  DEFAULT_EXERCISE_ICON_KEY,
  getExerciseIconDefinition,
  isKnownExerciseIconKey,
  suggestedExerciseIconKey,
} from '@/domain/icons/exercise-icon-registry';
import type { Exercise } from '@/domain/exercises/schemas';

describe('реестр иконок упражнений', () => {
  test('ключи уникальны и есть резервная иконка', () => {
    expect(() => assertUniqueExerciseIconKeys()).not.toThrow();
    expect(isKnownExerciseIconKey(DEFAULT_EXERCISE_ICON_KEY)).toBe(true);
  });

  test('неизвестный ключ безопасно даёт иконку по умолчанию', () => {
    const fallback = getExerciseIconDefinition('unknown_icon_xyz');
    expect(fallback.key).toBe(DEFAULT_EXERCISE_ICON_KEY);
  });

  test('подсказка иконки зависит от категории/нагрузки', () => {
    expect(suggestedExerciseIconKey('dumbbells', 'strength')).toBe('eq_dumbbell');
    expect(suggestedExerciseIconKey('swimming', 'swimming')).toBe('cardio_swim');
    expect(suggestedExerciseIconKey('treadmill', 'treadmill')).toBe('cardio_treadmill');
  });

  test('смена категории не перезаписывает явно выбранную иконку', () => {
    const draft = {
      ...createEmptyExerciseDraft(),
      iconKey: 'mus_biceps',
      iconKeyLocked: true,
    };
    const next = applyCategoryToDraft(draft, 'barbell');
    expect(next.iconKey).toBe('mus_biceps');
    expect(next.category).toBe('barbell');
  });

  test('смена категории предлагает новую иконку, если выбор не зафиксирован', () => {
    const draft = createEmptyExerciseDraft();
    expect(draft.iconKeyLocked).toBe(false);
    const next = applyCategoryToDraft(draft, 'bike');
    expect(next.iconKey).toBe('cardio_bike');
    expect(next.loadKind).toBe('bike');
  });

  test('сохранение иконки не меняет тип нагрузки', () => {
    const draft = {
      ...createEmptyExerciseDraft(),
      name: 'Жим',
      primaryMuscle: 'chest' as const,
      category: 'dumbbells' as const,
      loadKind: 'strength' as const,
      dumbbellWeightMode: 'per_dumbbell' as const,
      iconKey: 'mov_press',
      iconKeyLocked: true,
    };
    const saved = exerciseFromDraft(draft, null);
    expect(saved.iconKey).toBe('mov_press');
    expect(saved.loadKind).toBe('strength');
    expect(saved.category).toBe('dumbbells');
    expect(saved.dumbbellWeightMode).toBe('per_dumbbell');
  });

  test('редактирование иконки существующего упражнения сохраняет прочие поля', () => {
    const existing = exerciseFromDraft(
      {
        ...createEmptyExerciseDraft(),
        name: 'Тяга',
        primaryMuscle: 'back',
        category: 'barbell',
        loadKind: 'strength',
        iconKey: 'eq_barbell',
        iconKeyLocked: true,
      },
      null,
    );
    const draft = exerciseToDraft(existing);
    draft.iconKey = 'mov_pull';
    draft.iconKeyLocked = true;
    const updated = exerciseFromDraft(draft, existing);
    expect(updated.iconKey).toBe('mov_pull');
    expect(updated.name).toBe(existing.name);
    expect(updated.loadKind).toBe(existing.loadKind);
    expect(updated.muscles).toEqual(existing.muscles);
    expect(updated.id).toBe(existing.id);
  });

  test('draft без сохранённой иконки не считается locked', () => {
    const existing = {
      ...exerciseFromDraft(
        {
          ...createEmptyExerciseDraft(),
          name: 'Бег',
          primaryMuscle: 'endurance',
          category: 'treadmill',
          loadKind: 'treadmill',
          iconKey: 'cardio_treadmill',
          iconKeyLocked: true,
        },
        null,
      ),
      iconKey: null,
    } satisfies Exercise;
    const draft = exerciseToDraft(existing);
    expect(draft.iconKeyLocked).toBe(false);
    expect(draft.iconKey).toBe('cardio_treadmill');
  });
});
