import type { SQLiteDatabase } from 'expo-sqlite';

import { insertExercise, updateExercise } from '@/database/repositories/exercises-repository';
import type { DumbbellWeightMode, ExerciseCategory, LoadKind } from '@/domain/exercises/constants';
import { exerciseSchema, type Exercise, type ExerciseMuscle } from '@/domain/exercises/schemas';
import { suggestedExerciseIconKey } from '@/domain/icons/exercise-icon-registry';
import type { MuscleGroupId } from '@/domain/profile/constants';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

export type ExerciseDraft = {
  name: string;
  category: ExerciseCategory;
  loadKind: LoadKind;
  techniqueDescription: string;
  techniqueNotes: string;
  recommendedRestSeconds: string;
  dumbbellWeightMode: DumbbellWeightMode | null;
  iconKey: string;
  /** Пользователь явно выбрал иконку — не перезаписывать при смене категории. */
  iconKeyLocked: boolean;
  isFavorite: boolean;
  primaryMuscle: MuscleGroupId | null;
  secondaryMuscles: MuscleGroupId[];
};

export function createEmptyExerciseDraft(): ExerciseDraft {
  const category: ExerciseCategory = 'machines';
  const loadKind: LoadKind = 'strength';
  return {
    name: '',
    category,
    loadKind,
    techniqueDescription: '',
    techniqueNotes: '',
    recommendedRestSeconds: '',
    dumbbellWeightMode: null,
    iconKey: suggestedExerciseIconKey(category, loadKind),
    iconKeyLocked: false,
    isFavorite: false,
    primaryMuscle: null,
    secondaryMuscles: [],
  };
}

export function exerciseToDraft(exercise: Exercise): ExerciseDraft {
  const primary = exercise.muscles.find((muscle) => muscle.role === 'primary');
  return {
    name: exercise.name,
    category: exercise.category,
    loadKind: exercise.loadKind,
    techniqueDescription: exercise.techniqueDescription ?? '',
    techniqueNotes: exercise.techniqueNotes ?? '',
    recommendedRestSeconds:
      exercise.recommendedRestSeconds === null ? '' : String(exercise.recommendedRestSeconds),
    dumbbellWeightMode: exercise.dumbbellWeightMode,
    iconKey: exercise.iconKey ?? suggestedExerciseIconKey(exercise.category, exercise.loadKind),
    iconKeyLocked: exercise.iconKey !== null,
    isFavorite: exercise.isFavorite,
    primaryMuscle: primary?.muscleGroup ?? null,
    secondaryMuscles: exercise.muscles
      .filter((muscle) => muscle.role === 'secondary')
      .map((muscle) => muscle.muscleGroup),
  };
}

export function loadKindForCategory(category: ExerciseCategory, selected: LoadKind): LoadKind {
  if (category === 'swimming') {
    return 'swimming';
  }
  if (category === 'bike') {
    return 'bike';
  }
  if (category === 'treadmill') {
    return 'treadmill';
  }
  if (category === 'other_cardio') {
    return selected;
  }
  return 'strength';
}

export function applyCategoryToDraft(
  draft: ExerciseDraft,
  category: ExerciseCategory,
): ExerciseDraft {
  const loadKind = loadKindForCategory(
    category,
    category === 'other_cardio' ? draft.loadKind : 'strength',
  );
  return {
    ...draft,
    category,
    loadKind,
    dumbbellWeightMode: category === 'dumbbells' ? (draft.dumbbellWeightMode ?? 'per_dumbbell') : null,
    iconKey: draft.iconKeyLocked ? draft.iconKey : suggestedExerciseIconKey(category, loadKind),
  };
}

export async function saveExerciseDraft(
  db: SQLiteDatabase,
  draft: ExerciseDraft,
  existing: Exercise | null,
): Promise<Exercise> {
  const exercise = exerciseFromDraft(draft, existing);
  if (existing) {
    return updateExercise(db, exercise);
  }
  return insertExercise(db, exercise);
}

export function exerciseFromDraft(draft: ExerciseDraft, existing: Exercise | null): Exercise {
  const name = draft.name.trim();
  if (name.length === 0) {
    throw new Error('Укажите название упражнения.');
  }
  if (name.length > 200) {
    throw new Error('Название упражнения не длиннее 200 символов.');
  }
  if (!draft.primaryMuscle) {
    throw new Error('Выберите одну основную мышечную группу.');
  }

  const loadKind = loadKindForCategory(draft.category, draft.loadKind);
  const dumbbellWeightMode =
    draft.category === 'dumbbells' ? (draft.dumbbellWeightMode ?? 'per_dumbbell') : null;
  const muscles = musclesFromDraft(draft.primaryMuscle, draft.secondaryMuscles);
  const now = nowIsoUtc();
  const iconKey = draft.iconKey.trim() || suggestedExerciseIconKey(draft.category, loadKind);

  return exerciseSchema.parse({
    id: existing?.id ?? createId(),
    catalogKey: existing?.catalogKey ?? null,
    name,
    category: draft.category,
    loadKind,
    techniqueDescription: emptyToNull(draft.techniqueDescription),
    techniqueNotes: emptyToNull(draft.techniqueNotes),
    recommendedRestSeconds: parseOptionalRest(draft.recommendedRestSeconds),
    dumbbellWeightMode,
    iconKey,
    isFavorite: draft.isFavorite,
    isArchived: existing?.isArchived ?? false,
    isSystem: existing?.isSystem ?? false,
    muscles,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  });
}

function musclesFromDraft(
  primary: MuscleGroupId,
  secondary: readonly MuscleGroupId[],
): ExerciseMuscle[] {
  const muscles: ExerciseMuscle[] = [{ muscleGroup: primary, role: 'primary' }];
  for (const muscleGroup of secondary) {
    if (muscleGroup === primary || muscles.some((muscle) => muscle.muscleGroup === muscleGroup)) {
      continue;
    }
    muscles.push({ muscleGroup, role: 'secondary' });
  }
  return muscles;
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function parseOptionalRest(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (!/^\d+$/.test(trimmed)) {
    throw new Error('Отдых: укажите целое число секунд или оставьте поле пустым.');
  }
  const seconds = Number(trimmed);
  if (seconds < 0 || seconds > 3600) {
    throw new Error('Отдых: от 0 до 3600 секунд.');
  }
  return seconds;
}
