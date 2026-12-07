import { z } from 'zod';

import { roundWeightKg } from '@/utils/number-input';

const weightKgSchema = z
  .number()
  .min(30)
  .max(300)
  .transform((value) => roundWeightKg(value));

export const goalIdSchema = z.enum([
  'weight_loss',
  'muscle_gain',
  'strength',
  'endurance',
  'maintain',
  'mobility',
  'swim_technique',
]);

export const muscleGroupIdSchema = z.enum([
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'glutes',
  'quads',
  'hamstrings',
  'calves',
  'endurance',
]);

export const loadTypeIdSchema = z.enum([
  'machines',
  'dumbbells',
  'bodyweight',
  'swimming',
  'bike',
]);

export const experienceSchema = z.enum(['beginner', 'intermediate', 'advanced']);
export const sexSchema = z.enum(['unspecified', 'male', 'female']);

export const equipmentIdSchema = z.enum([
  'gym_machines',
  'dumbbells',
  'barbell',
  'cables',
  'pool',
  'bike',
  'bodyweight',
]);

export const goalSelectionSchema = z.object({
  id: goalIdSchema,
  priority: z.number().int().min(1).max(7),
});

const displayNameSchema = z
  .string()
  .max(40)
  .nullable()
  .transform((value) => {
    if (value == null) {
      return null;
    }
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  });

const userProfileObjectSchema = z.object({
  id: z.string().uuid(),
  displayName: displayNameSchema,
  age: z.number().int().min(14).max(100),
  heightCm: z.number().min(120).max(250),
  currentWeightKg: weightKgSchema,
  targetWeightKg: weightKgSchema.nullable(),
  sex: sexSchema,
  experienceLevel: experienceSchema,
  workoutsPerWeek: z.number().int().min(1).max(14),
  preferredDurationMinutes: z.number().int().min(15).max(240),
  preferredLoadTypes: z.array(loadTypeIdSchema).min(1),
  goals: z.array(goalSelectionSchema).min(1),
  priorityMuscleGroups: z.array(muscleGroupIdSchema),
  excludedMuscleGroups: z.array(muscleGroupIdSchema),
  // null = «не указано» (в SQLite пишется как пустая строка).
  unwantedExercises: z.string().max(1000).nullable(),
  loadRestrictions: z.string().max(1000).nullable(),
  recoveryNotes: z.string().max(1000).nullable(),
  availableEquipment: z.array(equipmentIdSchema),
  aiComments: z.string().max(2000).nullable(),
  onboardingCompletedAt: z.string().min(1),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

function refineMuscleGroupOverlap<
  T extends {
    priorityMuscleGroups: string[];
    excludedMuscleGroups: string[];
  },
>(value: T, context: z.RefinementCtx) {
  const overlap = value.priorityMuscleGroups.filter((item) =>
    value.excludedMuscleGroups.includes(item),
  );
  if (overlap.length > 0) {
    context.addIssue({
      code: 'custom',
      message: 'Одна и та же мышечная группа не может быть и приоритетной, и исключённой.',
      path: ['excludedMuscleGroups'],
    });
  }
}

export const userProfileSchema = userProfileObjectSchema.superRefine(refineMuscleGroupOverlap);

/** В Zod 4 нельзя вызывать omit() после superRefine — берём поля из базового объекта. */
export const profileDraftSchema = userProfileObjectSchema
  .omit({
    id: true,
    onboardingCompletedAt: true,
    createdAt: true,
    updatedAt: true,
  })
  .superRefine(refineMuscleGroupOverlap);

export type UserProfile = z.infer<typeof userProfileSchema>;
export type GoalSelection = z.infer<typeof goalSelectionSchema>;
export type ProfileDraft = z.infer<typeof profileDraftSchema>;
