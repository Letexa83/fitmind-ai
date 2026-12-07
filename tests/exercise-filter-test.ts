import {
  buildExerciseSearchHaystack,
  countActiveAdvancedFilters,
  createEmptyFilterState,
  filterExercisePickerRows,
  matchesEquipmentBand,
  matchesSearchQuery,
  type ExercisePickerRow,
} from '@/features/exercises/exercise-filter';
import type { Exercise } from '@/domain/exercises/schemas';

function makeExercise(patch: Partial<Exercise> & Pick<Exercise, 'id' | 'name' | 'category' | 'loadKind'>): Exercise {
  return {
    catalogKey: null,
    techniqueDescription: null,
    techniqueNotes: null,
    recommendedRestSeconds: null,
    dumbbellWeightMode: null,
    iconKey: null,
    isFavorite: false,
    isArchived: false,
    isSystem: false,
    muscles: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...patch,
  };
}

function makeRow(exercise: Exercise, extra?: Partial<ExercisePickerRow>): ExercisePickerRow {
  const equipmentNames = extra?.equipmentNames ?? [];
  return {
    exercise,
    equipmentIds: extra?.equipmentIds ?? [],
    equipmentNames,
    primaryEquipmentLabel: extra?.primaryEquipmentLabel ?? null,
    usageCount: extra?.usageCount ?? 0,
    lastUsedAt: extra?.lastUsedAt ?? null,
    hasPhoto: extra?.hasPhoto ?? false,
    searchHaystack:
      extra?.searchHaystack ??
      buildExerciseSearchHaystack({ exercise, equipmentNames }),
  };
}

describe('фильтры подбора упражнений', () => {
  test('поиск нормализует е/ё, регистр и несколько слов', () => {
    const row = makeRow(
      makeExercise({
        id: '1',
        name: 'Жим гантелей лёжа',
        category: 'dumbbells',
        loadKind: 'strength',
        muscles: [{ muscleGroup: 'chest', role: 'primary' }],
      }),
    );
    expect(matchesSearchQuery(row.searchHaystack, 'ЖИМ')).toBe(true);
    expect(matchesSearchQuery(row.searchHaystack, 'лежа')).toBe(true);
    expect(matchesSearchQuery(row.searchHaystack, 'жим  гантелей')).toBe(true);
    expect(matchesSearchQuery(row.searchHaystack, 'грудь')).toBe(true);
    expect(matchesSearchQuery(row.searchHaystack, 'спина')).toBe(false);
  });

  test('без оборудования только bodyweight без связей', () => {
    const body = makeRow(
      makeExercise({
        id: '1',
        name: 'Планка',
        category: 'bodyweight',
        loadKind: 'strength',
      }),
    );
    const swim = makeRow(
      makeExercise({
        id: '2',
        name: 'Брасс',
        category: 'swimming',
        loadKind: 'swimming',
      }),
    );
    const pullup = makeRow(
      makeExercise({
        id: '3',
        name: 'Подтягивания',
        category: 'bodyweight',
        loadKind: 'strength',
      }),
      { equipmentIds: ['eq1'], equipmentNames: ['Турник'] },
    );

    expect(matchesEquipmentBand(body, 'without_equipment')).toBe(true);
    expect(matchesEquipmentBand(swim, 'without_equipment')).toBe(false);
    expect(matchesEquipmentBand(pullup, 'without_equipment')).toBe(false);
    expect(matchesEquipmentBand(swim, 'with_equipment')).toBe(true);
  });

  test('без тренажёра включает гантели, но не блочный тренажёр', () => {
    const dumbbell = makeRow(
      makeExercise({
        id: '1',
        name: 'Жим гантелей',
        category: 'dumbbells',
        loadKind: 'strength',
      }),
    );
    const machine = makeRow(
      makeExercise({
        id: '2',
        name: 'Жим в тренажёре',
        category: 'machines',
        loadKind: 'strength',
      }),
    );
    expect(matchesEquipmentBand(dumbbell, 'without_machine')).toBe(true);
    expect(matchesEquipmentBand(dumbbell, 'with_machine')).toBe(false);
    expect(matchesEquipmentBand(machine, 'with_machine')).toBe(true);
    expect(matchesEquipmentBand(machine, 'without_machine')).toBe(false);
  });

  test('комбинация силовые + гантели + мышцы ИЛИ', () => {
    const rows = [
      makeRow(
        makeExercise({
          id: '1',
          name: 'Жим гантелей',
          category: 'dumbbells',
          loadKind: 'strength',
          muscles: [{ muscleGroup: 'chest', role: 'primary' }],
        }),
      ),
      makeRow(
        makeExercise({
          id: '2',
          name: 'Тяга гантели',
          category: 'dumbbells',
          loadKind: 'strength',
          muscles: [{ muscleGroup: 'back', role: 'primary' }],
        }),
      ),
      makeRow(
        makeExercise({
          id: '3',
          name: 'Брасс',
          category: 'swimming',
          loadKind: 'swimming',
          muscles: [{ muscleGroup: 'endurance', role: 'primary' }],
        }),
      ),
      makeRow(
        makeExercise({
          id: '4',
          name: 'Жим в тренажёре',
          category: 'machines',
          loadKind: 'strength',
          muscles: [{ muscleGroup: 'chest', role: 'primary' }],
        }),
      ),
    ];

    const filtered = filterExercisePickerRows(rows, {
      ...createEmptyFilterState(),
      loadKind: 'strength',
      equipmentBand: 'free_weights',
      muscleGroupIds: ['chest', 'back'],
    });

    expect(filtered.map((row) => row.exercise.id).sort()).toEqual(['1', '2']);
  });

  test('кардио без мышц не пропадает без мышечного фильтра', () => {
    const rows = [
      makeRow(
        makeExercise({
          id: '1',
          name: 'Дорожка',
          category: 'treadmill',
          loadKind: 'treadmill',
          muscles: [],
        }),
      ),
    ];
    const filtered = filterExercisePickerRows(rows, {
      ...createEmptyFilterState(),
      loadKind: 'cardio',
    });
    expect(filtered).toHaveLength(1);
  });

  test('счётчик расширенных фильтров', () => {
    expect(countActiveAdvancedFilters(createEmptyFilterState())).toBe(0);
    expect(
      countActiveAdvancedFilters({
        ...createEmptyFilterState(),
        favoritesOnly: true,
        equipmentBand: 'machines',
        muscleGroupIds: ['chest'],
      }),
    ).toBe(3);
  });

  test('производительность фильтрации ~800 строк', () => {
    const rows: ExercisePickerRow[] = [];
    for (let index = 0; index < 800; index += 1) {
      const category =
        index % 5 === 0 ? 'swimming' : index % 3 === 0 ? 'dumbbells' : 'machines';
      const loadKind =
        category === 'swimming' ? 'swimming' : ('strength' as const);
      const exercise = makeExercise({
        id: `ex-${index}`,
        name: `Упражнение ${index} жим гантелей`,
        category,
        loadKind,
        muscles: [{ muscleGroup: index % 2 === 0 ? 'chest' : 'back', role: 'primary' }],
        techniqueNotes: index % 7 === 0 ? 'Также называют: bench press' : null,
      });
      rows.push(makeRow(exercise));
    }

    const started = Date.now();
    const filtered = filterExercisePickerRows(rows, {
      ...createEmptyFilterState(),
      query: 'жим грудь',
      loadKind: 'strength',
      equipmentBand: 'free_weights',
    });
    const elapsed = Date.now() - started;

    expect(filtered.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(100);
  });
});
