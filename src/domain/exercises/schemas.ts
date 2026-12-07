import { z } from 'zod';

import {
  DUMBBELL_WEIGHT_MODES,
  EXERCISE_CATEGORIES,
  LOAD_KINDS,
  MUSCLE_ROLES,
  type ExerciseCategory,
  type LoadKind,
} from '@/domain/exercises/constants';
import { muscleGroupIdSchema } from '@/domain/profile/schemas';

const optionalText = (max: number) => z.string().trim().max(max).nullable();

export const exerciseMuscleSchema = z.object({
  muscleGroup: muscleGroupIdSchema,
  role: z.enum(MUSCLE_ROLES),
});

const exerciseObjectSchema = z.object({
  id: z.string().uuid(),
  catalogKey: z
    .string()
    .trim()
    .regex(/^[a-z0-9_]+$/)
    .max(64)
    .nullable(),
  name: z.string().trim().min(1).max(200),
  category: z.enum(EXERCISE_CATEGORIES),
  loadKind: z.enum(LOAD_KINDS),
  techniqueDescription: optionalText(4000),
  techniqueNotes: optionalText(2000),
  recommendedRestSeconds: z.number().int().min(0).max(3600).nullable(),
  dumbbellWeightMode: z.enum(DUMBBELL_WEIGHT_MODES).nullable(),
  iconKey: z
    .string()
    .trim()
    .regex(/^[a-z0-9_]+$/)
    .max(64)
    .nullable(),
  isFavorite: z.boolean(),
  isArchived: z.boolean(),
  isSystem: z.boolean(),
  muscles: z.array(exerciseMuscleSchema).min(1).max(12),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

function expectedLoadKind(category: ExerciseCategory): LoadKind | null {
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
    return null;
  }
  return 'strength';
}

export const exerciseSchema = exerciseObjectSchema.superRefine((value, context) => {
  const primaryCount = value.muscles.filter((muscle) => muscle.role === 'primary').length;
  if (primaryCount !== 1) {
    context.addIssue({
      code: 'custom',
      message: 'У упражнения должна быть ровно одна основная мышечная группа.',
      path: ['muscles'],
    });
  }

  const groups = value.muscles.map((muscle) => muscle.muscleGroup);
  if (new Set(groups).size !== groups.length) {
    context.addIssue({
      code: 'custom',
      message: 'Мышечная группа не должна повторяться.',
      path: ['muscles'],
    });
  }

  const loadKind = expectedLoadKind(value.category);
  if (loadKind !== null && value.loadKind !== loadKind) {
    context.addIssue({
      code: 'custom',
      message: 'Тип нагрузки не соответствует категории упражнения.',
      path: ['loadKind'],
    });
  }

  if (value.category === 'dumbbells' && value.dumbbellWeightMode === null) {
    context.addIssue({
      code: 'custom',
      message: 'Для гантелей укажите, как считать вес: одна гантель или пара.',
      path: ['dumbbellWeightMode'],
    });
  }

  if (value.category !== 'dumbbells' && value.dumbbellWeightMode !== null) {
    context.addIssue({
      code: 'custom',
      message: 'Способ учёта веса гантелей применим только к гантелям.',
      path: ['dumbbellWeightMode'],
    });
  }
});

export type ExerciseMuscle = z.infer<typeof exerciseMuscleSchema>;
export type Exercise = z.infer<typeof exerciseSchema>;
