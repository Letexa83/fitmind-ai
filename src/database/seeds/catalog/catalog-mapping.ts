import type { ExerciseCategory, LoadKind } from '@/domain/exercises/constants';
import {
  DEFAULT_EXERCISE_ICON_KEY,
  isKnownExerciseIconKey,
  suggestedExerciseIconKey,
} from '@/domain/icons/exercise-icon-registry';
import type { MuscleGroupId } from '@/domain/profile/constants';

/** Русские названия мышц из каталога → канонические id приложения. */
export const MUSCLE_LABEL_TO_ID: Record<string, MuscleGroupId> = {
  грудные: 'chest',
  грудь: 'chest',
  широчайшие: 'back',
  ромбовидные: 'back',
  трапеции: 'back',
  'разгибатели спины': 'back',
  спина: 'back',
  плечи: 'shoulders',
  'передние дельты': 'shoulders',
  'средние дельты': 'shoulders',
  'задние дельты': 'shoulders',
  'наружные ротаторы плеча': 'shoulders',
  бицепс: 'biceps',
  плечевая: 'biceps',
  трицепс: 'triceps',
  предплечья: 'forearms',
  плечелучевая: 'forearms',
  'сгибатели кисти': 'forearms',
  'разгибатели кисти': 'forearms',
  'прямая мышца живота': 'abs',
  'косые мышцы живота': 'abs',
  кор: 'abs',
  пресс: 'abs',
  ягодичные: 'glutes',
  'средние и малые ягодичные': 'glutes',
  квадрицепсы: 'quads',
  'сгибатели бедра': 'quads',
  'приводящие бедра': 'quads',
  ноги: 'quads',
  'задняя поверхность бедра': 'hamstrings',
  икроножные: 'calves',
  камбаловидные: 'calves',
};

export const ICON_HINT_TO_KEY: Record<string, string> = {
  chest: 'mus_chest',
  back: 'mus_back',
  shoulders: 'mus_shoulders',
  biceps: 'mus_biceps',
  triceps: 'mus_triceps',
  forearms: 'mus_forearms',
  core: 'mus_abs',
  abs: 'mus_abs',
  glutes: 'mus_glutes',
  legs: 'mus_legs',
  swimming: 'cardio_swim',
  swim: 'cardio_swim',
  bike: 'cardio_bike',
  treadmill: 'cardio_treadmill',
  dumbbell: 'eq_dumbbell',
  barbell: 'eq_barbell',
  kettlebell: 'eq_kettlebell',
  machine: 'eq_machine',
  cable: 'eq_cable',
  band: 'eq_band',
  bodyweight: 'eq_bodyweight',
};

const MACHINE_EQUIPMENT = new Set([
  'smith',
  'chest_press',
  'pec_deck',
  'lat_pulldown',
  'seated_row',
  'row_machine',
  'shoulder_press',
  'lateral_machine',
  'reverse_fly',
  'preacher',
  'biceps_machine',
  'triceps_machine',
  'assisted',
  'leg_press',
  'hack',
  'leg_ext',
  'leg_curl_seated',
  'leg_curl_lying',
  'hip_abduct',
  'hip_adduct',
  'hip_thrust',
  'calf_standing',
  'calf_seated',
  'back_extension',
  'ab_machine',
  'cable',
  'crossover',
]);

export function mapMuscleLabel(label: string): MuscleGroupId | null {
  const key = label.trim().toLocaleLowerCase('ru-RU');
  return MUSCLE_LABEL_TO_ID[key] ?? null;
}

export function mapIconHint(
  iconHint: string | null | undefined,
  category: ExerciseCategory,
  loadKind: LoadKind,
): string {
  if (iconHint) {
    const mapped = ICON_HINT_TO_KEY[iconHint.trim().toLowerCase()];
    if (mapped && isKnownExerciseIconKey(mapped)) {
      return mapped;
    }
    if (isKnownExerciseIconKey(iconHint)) {
      return iconHint;
    }
  }
  return suggestedExerciseIconKey(category, loadKind) || DEFAULT_EXERCISE_ICON_KEY;
}

export function mapLoadKind(value: string): LoadKind | null {
  if (value === 'strength' || value === 'swimming' || value === 'bike' || value === 'treadmill') {
    return value;
  }
  return null;
}

export function inferExerciseCategory(input: {
  loadKind: LoadKind;
  requiredKeys: readonly string[];
  optionalKeys: readonly string[];
}): ExerciseCategory {
  if (input.loadKind === 'swimming') {
    return 'swimming';
  }
  if (input.loadKind === 'bike') {
    return 'bike';
  }
  if (input.loadKind === 'treadmill') {
    return 'treadmill';
  }

  const keys = [...input.requiredKeys, ...input.optionalKeys];
  if (keys.includes('dumbbells') || keys.includes('kettlebell')) {
    return 'dumbbells';
  }
  if (keys.includes('barbell') || keys.includes('ezbar')) {
    return 'barbell';
  }
  if (keys.some((key) => key === 'cable' || key === 'crossover' || key.includes('handle') || key === 'rope' || key === 'ankle_strap')) {
    return 'cables';
  }
  if (keys.some((key) => MACHINE_EQUIPMENT.has(key))) {
    return 'machines';
  }
  if (
    keys.some((key) =>
      ['pullup_bar', 'dip_bars', 'mat', 'band', 'step'].includes(key),
    ) ||
    keys.length === 0
  ) {
    return 'bodyweight';
  }
  return 'machines';
}

export function mapPrimaryAndSecondaryMuscles(input: {
  primary: readonly string[];
  secondary: readonly string[];
  loadKind: LoadKind;
}): { primary: MuscleGroupId; secondary: MuscleGroupId[]; unmapped: string[] } {
  const unmapped: string[] = [];
  const mappedPrimary: MuscleGroupId[] = [];
  for (const label of input.primary) {
    const id = mapMuscleLabel(label);
    if (id) {
      mappedPrimary.push(id);
    } else {
      unmapped.push(label);
    }
  }
  const mappedSecondary: MuscleGroupId[] = [];
  for (const label of input.secondary) {
    const id = mapMuscleLabel(label);
    if (id) {
      mappedSecondary.push(id);
    } else {
      unmapped.push(label);
    }
  }

  let primary: MuscleGroupId;
  if (mappedPrimary.length > 0) {
    primary = mappedPrimary[0]!;
  } else if (input.loadKind !== 'strength') {
    primary = 'endurance';
  } else if (mappedSecondary.length > 0) {
    primary = mappedSecondary[0]!;
  } else {
    primary = 'endurance';
  }

  const secondary = [
    ...mappedPrimary.slice(1),
    ...mappedSecondary.filter((id) => id !== primary),
  ].filter((id, index, all) => all.indexOf(id) === index && id !== primary);

  return { primary, secondary, unmapped };
}
