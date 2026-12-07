import {
  isCardioLoadKind,
  type ExerciseCategory,
  type LoadKind,
} from '@/domain/exercises/constants';
import type { Exercise } from '@/domain/exercises/schemas';
import { MUSCLE_GROUP_OPTIONS, type MuscleGroupId } from '@/domain/profile/constants';
import { normalizeSearch, searchTokens } from '@/utils/search-normalize';

export type LoadKindFilter = 'all' | 'strength' | 'cardio';

export type EquipmentBandFilter =
  | 'any'
  | 'with_equipment'
  | 'without_equipment'
  | 'with_machine'
  | 'without_machine'
  | 'free_weights'
  | 'machines';

export type ExerciseSortMode =
  | 'relevance'
  | 'name'
  | 'favorites_first'
  | 'recent'
  | 'frequent';

export type ExerciseFilterState = {
  query: string;
  loadKind: LoadKindFilter;
  /** Конкретный вид кардио; учитывается при loadKind === 'cardio' или 'all'. */
  cardioLoadKind: LoadKind | null;
  equipmentBand: EquipmentBandFilter;
  /** Конкретные экземпляры оборудования (ИЛИ). */
  equipmentIds: string[];
  muscleGroupIds: MuscleGroupId[];
  includeSecondaryMuscles: boolean;
  favoritesOnly: boolean;
  includeArchived: boolean;
  archivedOnly: boolean;
  withPhotosOnly: boolean;
  sort: ExerciseSortMode;
};

export const DEFAULT_EXERCISE_FILTER_STATE: ExerciseFilterState = {
  query: '',
  loadKind: 'all',
  cardioLoadKind: null,
  equipmentBand: 'any',
  equipmentIds: [],
  muscleGroupIds: [],
  includeSecondaryMuscles: false,
  favoritesOnly: false,
  includeArchived: false,
  archivedOnly: false,
  withPhotosOnly: false,
  sort: 'relevance',
};

export type ExercisePickerRow = {
  exercise: Exercise;
  equipmentIds: string[];
  equipmentNames: string[];
  primaryEquipmentLabel: string | null;
  usageCount: number;
  lastUsedAt: string | null;
  hasPhoto: boolean;
  searchHaystack: string;
};

const MUSCLE_LABEL_BY_ID = Object.fromEntries(
  MUSCLE_GROUP_OPTIONS.map((item) => [item.id, item.label]),
) as Record<MuscleGroupId, string>;

export function createEmptyFilterState(
  patch?: Partial<ExerciseFilterState>,
): ExerciseFilterState {
  return { ...DEFAULT_EXERCISE_FILTER_STATE, ...patch };
}

export function countActiveAdvancedFilters(state: ExerciseFilterState): number {
  let count = 0;
  if (state.equipmentBand !== 'any') count += 1;
  if (state.equipmentIds.length > 0) count += 1;
  if (state.muscleGroupIds.length > 0) count += 1;
  if (state.includeSecondaryMuscles) count += 1;
  if (state.favoritesOnly) count += 1;
  if (state.archivedOnly || state.includeArchived) count += 1;
  if (state.withPhotosOnly) count += 1;
  if (state.cardioLoadKind) count += 1;
  if (state.sort !== 'relevance' && state.sort !== 'name') count += 1;
  return count;
}

/**
 * Семантика «без оборудования»: категория bodyweight и нет связей с инвентарём.
 * Плавание/вело/дорожка и силовые с категорией инвентаря — не «без оборудования»,
 * даже если связь exercise_equipment пуста (место/тип заданы категорией).
 */
export function isWithoutEquipment(row: Pick<ExercisePickerRow, 'exercise' | 'equipmentIds'>): boolean {
  return row.exercise.category === 'bodyweight' && row.equipmentIds.length === 0;
}

/** Стационарный тренажёр / кардиомашина (не свободный инвентарь и не «только вес тела»). */
export function isStationaryMachineCategory(category: ExerciseCategory): boolean {
  return (
    category === 'machines' ||
    category === 'cables' ||
    category === 'bike' ||
    category === 'treadmill'
  );
}

/**
 * «Без тренажёра» ≠ «без оборудования»:
 * гантели/штанга/свой вес могут быть без стационарного тренажёра.
 */
export function isWithoutMachine(row: Pick<ExercisePickerRow, 'exercise'>): boolean {
  return !isStationaryMachineCategory(row.exercise.category);
}

export function matchesEquipmentBand(
  row: Pick<ExercisePickerRow, 'exercise' | 'equipmentIds'>,
  band: EquipmentBandFilter,
): boolean {
  if (band === 'any') {
    return true;
  }
  const category = row.exercise.category;
  if (band === 'without_equipment') {
    return isWithoutEquipment(row);
  }
  if (band === 'with_equipment') {
    return !isWithoutEquipment(row);
  }
  if (band === 'without_machine') {
    return isWithoutMachine(row);
  }
  if (band === 'with_machine') {
    return isStationaryMachineCategory(category);
  }
  if (band === 'free_weights') {
    return category === 'dumbbells' || category === 'barbell';
  }
  if (band === 'machines') {
    return category === 'machines' || category === 'cables';
  }
  return true;
}

export function matchesLoadKindFilter(
  loadKind: LoadKind,
  filter: LoadKindFilter,
  cardioLoadKind: LoadKind | null,
): boolean {
  if (filter === 'strength') {
    return loadKind === 'strength';
  }
  if (filter === 'cardio') {
    if (!isCardioLoadKind(loadKind)) {
      return false;
    }
    if (cardioLoadKind && isCardioLoadKind(cardioLoadKind)) {
      return loadKind === cardioLoadKind;
    }
    return true;
  }
  if (cardioLoadKind && isCardioLoadKind(cardioLoadKind)) {
    return loadKind === cardioLoadKind;
  }
  return true;
}

export function matchesMuscleFilter(
  exercise: Exercise,
  muscleGroupIds: MuscleGroupId[],
  includeSecondary: boolean,
): boolean {
  if (muscleGroupIds.length === 0) {
    return true;
  }
  // Кардио без мышц не отсекаем при пустом фильтре; при активном — только явные совпадения.
  const targets = exercise.muscles.filter(
    (muscle) => includeSecondary || muscle.role === 'primary',
  );
  return targets.some((muscle) => muscleGroupIds.includes(muscle.muscleGroup));
}

export function buildExerciseSearchHaystack(input: {
  exercise: Exercise;
  equipmentNames: string[];
}): string {
  const muscleLabels = input.exercise.muscles
    .map((muscle) => MUSCLE_LABEL_BY_ID[muscle.muscleGroup] ?? muscle.muscleGroup)
    .join(' ');
  return normalizeSearch(
    [
      input.exercise.name,
      input.exercise.techniqueNotes ?? '',
      input.exercise.techniqueDescription ?? '',
      muscleLabels,
      ...input.equipmentNames,
      input.exercise.category,
      input.exercise.loadKind,
    ].join(' '),
  );
}

export function matchesSearchQuery(haystack: string, query: string): boolean {
  const tokens = searchTokens(query);
  if (tokens.length === 0) {
    return true;
  }
  return tokens.every((token) => haystack.includes(token));
}

export function relevanceScore(haystack: string, name: string, query: string): number {
  const tokens = searchTokens(query);
  if (tokens.length === 0) {
    return 0;
  }
  const normalizedName = normalizeSearch(name);
  let score = 0;
  for (const token of tokens) {
    if (normalizedName.startsWith(token)) {
      score += 40;
    } else if (normalizedName.includes(token)) {
      score += 25;
    } else if (haystack.includes(token)) {
      score += 10;
    }
  }
  return score;
}

export function filterExercisePickerRows(
  rows: ExercisePickerRow[],
  state: ExerciseFilterState,
): ExercisePickerRow[] {
  const filtered = rows.filter((row) => {
    if (state.archivedOnly) {
      if (!row.exercise.isArchived) {
        return false;
      }
    } else if (!state.includeArchived && row.exercise.isArchived) {
      return false;
    }
    if (state.favoritesOnly && !row.exercise.isFavorite) {
      return false;
    }
    if (state.withPhotosOnly && !row.hasPhoto) {
      return false;
    }
    if (
      !matchesLoadKindFilter(row.exercise.loadKind, state.loadKind, state.cardioLoadKind)
    ) {
      return false;
    }
    if (!matchesEquipmentBand(row, state.equipmentBand)) {
      return false;
    }
    if (state.equipmentIds.length > 0) {
      const linked = new Set(row.equipmentIds);
      if (!state.equipmentIds.some((id) => linked.has(id))) {
        return false;
      }
    }
    if (!matchesMuscleFilter(row.exercise, state.muscleGroupIds, state.includeSecondaryMuscles)) {
      return false;
    }
    if (!matchesSearchQuery(row.searchHaystack, state.query)) {
      return false;
    }
    return true;
  });

  return sortExercisePickerRows(filtered, state);
}

export function sortExercisePickerRows(
  rows: ExercisePickerRow[],
  state: ExerciseFilterState,
): ExercisePickerRow[] {
  const copy = [...rows];
  const query = state.query;
  copy.sort((left, right) => {
    if (state.sort === 'favorites_first') {
      const fav = Number(right.exercise.isFavorite) - Number(left.exercise.isFavorite);
      if (fav !== 0) {
        return fav;
      }
    }
    if (state.sort === 'recent') {
      const leftTs = left.lastUsedAt ?? '';
      const rightTs = right.lastUsedAt ?? '';
      if (leftTs !== rightTs) {
        return rightTs.localeCompare(leftTs);
      }
    }
    if (state.sort === 'frequent') {
      if (left.usageCount !== right.usageCount) {
        return right.usageCount - left.usageCount;
      }
    }
    if (state.sort === 'relevance' || (query.trim() && state.sort === 'name')) {
      const leftScore = relevanceScore(left.searchHaystack, left.exercise.name, query);
      const rightScore = relevanceScore(right.searchHaystack, right.exercise.name, query);
      if (leftScore !== rightScore) {
        return rightScore - leftScore;
      }
    }
    return left.exercise.name.localeCompare(right.exercise.name, 'ru');
  });
  return copy;
}

export function equipmentBandLabel(band: EquipmentBandFilter): string {
  switch (band) {
    case 'any':
      return 'Любое оборудование';
    case 'with_equipment':
      return 'С оборудованием';
    case 'without_equipment':
      return 'Без оборудования';
    case 'with_machine':
      return 'С тренажёром';
    case 'without_machine':
      return 'Без тренажёра';
    case 'free_weights':
      return 'Свободные веса';
    case 'machines':
      return 'Тренажёры (категория)';
    default:
      return band;
  }
}

/** Быстрый фильтр на главном экране подбора (макет). */
export function machineQuickFilterLabel(band: EquipmentBandFilter): string {
  if (band === 'with_machine') {
    return 'С тренажёром';
  }
  if (band === 'without_machine') {
    return 'Без тренажёра';
  }
  return 'Все тренажёры';
}

export function primaryMuscleLabels(exercise: Exercise): string {
  return exercise.muscles
    .filter((muscle) => muscle.role === 'primary')
    .map((muscle) => MUSCLE_LABEL_BY_ID[muscle.muscleGroup] ?? muscle.muscleGroup)
    .join(', ');
}

export function categoryImpliesInventory(category: ExerciseCategory): boolean {
  return category !== 'bodyweight';
}
