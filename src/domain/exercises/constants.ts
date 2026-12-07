export const EXERCISE_CATEGORIES = [
  'machines',
  'dumbbells',
  'barbell',
  'bodyweight',
  'cables',
  'swimming',
  'bike',
  'treadmill',
  'other_cardio',
] as const;

export type ExerciseCategory = (typeof EXERCISE_CATEGORIES)[number];

export const EXERCISE_CATEGORY_LABEL: Record<ExerciseCategory, string> = {
  machines: 'Тренажёры',
  dumbbells: 'Гантели',
  barbell: 'Штанга',
  bodyweight: 'Собственный вес',
  cables: 'Блоки и кроссоверы',
  swimming: 'Плавание',
  bike: 'Велотренажёр',
  treadmill: 'Беговая дорожка',
  other_cardio: 'Прочее кардио',
};

/** Тип измеряемой нагрузки. Чужие поля другого типа в плане не требуются. */
export const LOAD_KINDS = ['strength', 'swimming', 'bike', 'treadmill'] as const;
export type LoadKind = (typeof LOAD_KINDS)[number];

export const CARDIO_LOAD_KINDS = ['swimming', 'bike', 'treadmill'] as const;
export type CardioLoadKind = (typeof CARDIO_LOAD_KINDS)[number];

export function isCardioLoadKind(loadKind: string): loadKind is CardioLoadKind {
  return (CARDIO_LOAD_KINDS as readonly string[]).includes(loadKind);
}

export const LOAD_KIND_LABEL: Record<LoadKind, string> = {
  strength: 'Силовая',
  swimming: 'Плавание',
  bike: 'Велотренажёр',
  treadmill: 'Беговая дорожка',
};

export const MUSCLE_ROLES = ['primary', 'secondary'] as const;
export type MuscleRole = (typeof MUSCLE_ROLES)[number];

export const MUSCLE_ROLE_LABEL: Record<MuscleRole, string> = {
  primary: 'Основная',
  secondary: 'Дополнительная',
};

export const DUMBBELL_WEIGHT_MODES = ['per_dumbbell', 'pair_total'] as const;
export type DumbbellWeightMode = (typeof DUMBBELL_WEIGHT_MODES)[number];

export const DUMBBELL_WEIGHT_MODE_LABEL: Record<DumbbellWeightMode, string> = {
  per_dumbbell: 'Вес одной гантели',
  pair_total: 'Суммарный вес двух гантелей',
};
