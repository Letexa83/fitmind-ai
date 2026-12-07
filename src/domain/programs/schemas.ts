import { z } from 'zod';

import { EXERCISE_CATEGORIES } from '@/domain/exercises/constants';
import { planLoadParamsSchema } from '@/domain/programs/load-params';
import {
  PROGRAM_SCHEDULE_MODES,
  PROGRAM_VERSION_SOURCES,
  PROGRAM_VERSION_STATUSES,
} from '@/domain/programs/constants';
import { restPolicySchema } from '@/domain/workout/rest-policy';

const optionalText = (max: number) => z.string().trim().max(max).nullable();
const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** 0 = воскресенье … 6 = суббота, как у Date.getDay(). */
export const weekdaySchema = z.number().int().min(0).max(6);

export const programSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(200),
  description: optionalText(2000),
  goal: optionalText(200),
  startDate: localDateSchema.nullable(),
  cycleLengthWeeks: z.number().int().min(1).max(104).nullable(),
  /** Продолжительность тренировочного цикла в календарных днях (включая отдых). */
  durationDays: z.number().int().min(1).max(730).nullable(),
  scheduleMode: z.enum(PROGRAM_SCHEDULE_MODES),
  targetWorkoutsPerWeek: z.number().int().min(1).max(14),
  sequencePosition: z.number().int().min(0).max(10000),
  isActive: z.boolean(),
  isArchived: z.boolean(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const programVersionSchema = z.object({
  id: z.string().uuid(),
  programId: z.string().uuid(),
  versionNumber: z.number().int().min(1),
  status: z.enum(PROGRAM_VERSION_STATUSES),
  source: z.enum(PROGRAM_VERSION_SOURCES),
  comment: optionalText(2000),
  changeReason: optionalText(500),
  /** null = полностью наследовать общие настройки приложения. */
  restPolicy: restPolicySchema.nullable().default(null),
  createdAt: z.string().min(1),
  publishedAt: z.string().min(1).nullable(),
});

export const workoutTemplateSchema = z
  .object({
    id: z.string().uuid(),
    programVersionId: z.string().uuid(),
    logicalTemplateId: z.string().uuid(),
    name: z.string().trim().min(1).max(200),
    sortOrder: z.number().int().min(0),
    weekdays: z.array(weekdaySchema).max(7),
    notes: optionalText(2000),
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
  })
  .superRefine((value, context) => {
    if (new Set(value.weekdays).size !== value.weekdays.length) {
      context.addIssue({
        code: 'custom',
        message: 'День недели в шаблоне не должен повторяться.',
        path: ['weekdays'],
      });
    }
  });

export const workoutTemplateItemSchema = z.object({
  id: z.string().uuid(),
  templateId: z.string().uuid(),
  logicalItemId: z.string().uuid(),
  exerciseId: z.string().uuid(),
  equipmentId: z.string().uuid().nullable(),
  sortOrder: z.number().int().min(0),
  params: planLoadParamsSchema,
  exerciseNameSnapshot: z.string().trim().min(1).max(200),
  exerciseCategorySnapshot: z.enum(EXERCISE_CATEGORIES),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type Program = z.infer<typeof programSchema>;
export type ProgramVersion = z.infer<typeof programVersionSchema>;
export type WorkoutTemplate = z.infer<typeof workoutTemplateSchema>;
export type WorkoutTemplateItem = z.infer<typeof workoutTemplateItemSchema>;

export type WorkoutTemplateWithItems = WorkoutTemplate & {
  items: WorkoutTemplateItem[];
};

export type ProgramVersionTree = {
  version: ProgramVersion;
  templates: WorkoutTemplateWithItems[];
};
