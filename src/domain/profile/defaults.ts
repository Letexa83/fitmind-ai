import type { ProfileDraft, UserProfile } from './schemas';

export type OnboardingDraft = Omit<ProfileDraft, 'currentWeightKg' | 'targetWeightKg'> & {
  currentWeightKg: number | null;
  targetWeightKg: number | null;
};

/** Черновик формы из уже сохранённого профиля (редактор, не мастер). */
export function profileToDraft(profile: UserProfile): OnboardingDraft {
  return {
    displayName: profile.displayName,
    age: profile.age,
    heightCm: profile.heightCm,
    currentWeightKg: profile.currentWeightKg,
    targetWeightKg: profile.targetWeightKg,
    sex: profile.sex,
    experienceLevel: profile.experienceLevel,
    workoutsPerWeek: profile.workoutsPerWeek,
    preferredDurationMinutes: profile.preferredDurationMinutes,
    preferredLoadTypes: profile.preferredLoadTypes,
    goals: profile.goals,
    priorityMuscleGroups: profile.priorityMuscleGroups,
    excludedMuscleGroups: profile.excludedMuscleGroups,
    unwantedExercises: profile.unwantedExercises,
    loadRestrictions: profile.loadRestrictions,
    recoveryNotes: profile.recoveryNotes,
    availableEquipment: profile.availableEquipment,
    aiComments: profile.aiComments,
  };
}

/**
 * Редактируемые стартовые значения из раздела 3.4 SPEC.md.
 * Не являются жёсткой бизнес-логикой. Вес пользователь вводит сам.
 */
export function createStarterProfileDraft(): OnboardingDraft {
  return {
    displayName: null,
    age: 45,
    heightCm: 200,
    currentWeightKg: null,
    targetWeightKg: null,
    sex: 'unspecified',
    experienceLevel: 'intermediate',
    workoutsPerWeek: 4,
    preferredDurationMinutes: 60,
    preferredLoadTypes: ['dumbbells', 'machines', 'swimming', 'bike'],
    goals: [
      { id: 'weight_loss', priority: 1 },
      { id: 'muscle_gain', priority: 2 },
    ],
    priorityMuscleGroups: ['biceps', 'triceps', 'chest', 'back', 'shoulders'],
    excludedMuscleGroups: ['quads', 'hamstrings', 'calves', 'glutes'],
    unwantedExercises: 'Исключить силовые упражнения на ноги.',
    loadRestrictions: null,
    recoveryNotes: null,
    availableEquipment: ['gym_machines', 'dumbbells', 'pool', 'bike'],
    aiComments:
      'Предпочтительное кардио: плавание брассом. Дополнительное кардио: велотренажёр. Развитие мышц верхней части тела.',
  };
}
