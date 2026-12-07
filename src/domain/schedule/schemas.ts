import { z } from 'zod';

import {
  REASON_CATEGORIES,
  SCHEDULE_EVENT_SOURCES,
  SCHEDULE_EVENT_TYPES,
  SCHEDULE_ORIGINS,
  SCHEDULE_STATUSES,
} from '@/domain/schedule/constants';
import {
  fixedScheduleOccurrenceKey,
  manualScheduleOccurrenceKey,
} from '@/domain/schedule/occurrence-key';
import {
  bikePlanParamsSchema,
  planLoadParamsSchema,
  strengthPlanParamsSchema,
  swimmingPlanParamsSchema,
  treadmillPlanParamsSchema,
} from '@/domain/programs/load-params';

const optionalText = (max: number) => z.string().trim().max(max).nullable();
const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const scheduleStatusSchema = z.enum(SCHEDULE_STATUSES);
export const scheduleEventTypeSchema = z.enum(SCHEDULE_EVENT_TYPES);
export const scheduleEventSourceSchema = z.enum(SCHEDULE_EVENT_SOURCES);
export const scheduleOriginSchema = z.enum(SCHEDULE_ORIGINS);
export const reasonCategorySchema = z.enum(REASON_CATEGORIES);

export const scheduleChangeReasonSchema = z.object({
  id: z.string().uuid(),
  code: z
    .string()
    .trim()
    .regex(/^[A-Z0-9_]+$/)
    .max(64),
  name: z.string().trim().min(1).max(200),
  category: reasonCategorySchema,
  isSystem: z.boolean(),
  isArchived: z.boolean(),
  sortOrder: z.number().int().min(0).max(10000),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

const scheduledWorkoutObjectSchema = z.object({
  id: z.string().uuid(),
  programId: z.string().uuid(),
  planningCycleId: z.string().uuid(),
  programVersionId: z.string().uuid(),
  templateId: z.string().uuid(),
  logicalTemplateId: z.string().uuid(),
  localDate: localDateSchema,
  originalLocalDate: localDateSchema,
  status: scheduleStatusSchema,
  isRescheduled: z.boolean(),
  origin: scheduleOriginSchema,
  sequenceIndex: z.number().int().min(0).max(10000).nullable(),
  scheduleOccurrenceKey: z.string().min(1).max(200),
  timezone: z.string().trim().min(1).max(64).default('local'),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const scheduledWorkoutSchema = scheduledWorkoutObjectSchema.superRefine((value, context) => {
  const expectedKey =
    value.origin === 'generated'
      ? fixedScheduleOccurrenceKey(
          value.programId,
          value.planningCycleId,
          value.logicalTemplateId,
          value.originalLocalDate,
        )
      : manualScheduleOccurrenceKey(value.id);

  if (value.scheduleOccurrenceKey !== expectedKey) {
    context.addIssue({
      code: 'custom',
      message: 'Ключ слота расписания не совпадает с программой, циклом, днём и исходной датой.',
      path: ['scheduleOccurrenceKey'],
    });
  }

  if (value.localDate !== value.originalLocalDate && !value.isRescheduled) {
    context.addIssue({
      code: 'custom',
      message: 'Если дата изменилась, отметьте тренировку как перенесённую.',
      path: ['isRescheduled'],
    });
  }
});

export const scheduleEventSchema = z.object({
  id: z.string().uuid(),
  scheduledWorkoutId: z.string().uuid(),
  eventType: scheduleEventTypeSchema,
  source: scheduleEventSourceSchema,
  occurredAt: z.string().min(1),
  fromLocalDate: localDateSchema.nullable(),
  toLocalDate: localDateSchema.nullable(),
  fromStatus: scheduleStatusSchema.nullable(),
  toStatus: scheduleStatusSchema.nullable(),
  fromLogicalTemplateId: z.string().uuid().nullable(),
  toLogicalTemplateId: z.string().uuid().nullable(),
  fromProgramVersionId: z.string().uuid().nullable(),
  toProgramVersionId: z.string().uuid().nullable(),
  fromSequenceIndex: z.number().int().min(0).max(10000).nullable(),
  toSequenceIndex: z.number().int().min(0).max(10000).nullable(),
  comment: optionalText(2000),
  createdAt: z.string().min(1),
});

export const scheduleEventReasonInputSchema = z.object({
  id: z.string().uuid(),
  reasonId: z.string().uuid(),
  isPrimary: z.boolean(),
});

export const scheduleEventReasonSchema = z.object({
  id: z.string().uuid(),
  eventId: z.string().uuid(),
  reasonId: z.string().uuid(),
  isPrimary: z.boolean(),
  codeSnapshot: z.string().trim().min(1).max(64),
  nameSnapshot: z.string().trim().min(1).max(200),
  categorySnapshot: reasonCategorySchema,
  createdAt: z.string().min(1),
});

export const scheduleEventReasonListSchema = z.array(scheduleEventReasonInputSchema).superRefine(
  (reasons, context) => {
    const primaryCount = reasons.filter((reason) => reason.isPrimary).length;
    if (primaryCount > 1) {
      context.addIssue({
        code: 'custom',
        message: 'У события может быть не больше одной основной причины.',
      });
    }

    const ids = reasons.map((reason) => reason.reasonId);
    if (new Set(ids).size !== ids.length) {
      context.addIssue({
        code: 'custom',
        message: 'Одна и та же причина не должна повторяться в событии.',
      });
    }
  },
);

export type ScheduleChangeReason = z.infer<typeof scheduleChangeReasonSchema>;
export type ScheduledWorkout = z.infer<typeof scheduledWorkoutSchema>;
export type ScheduleEvent = z.infer<typeof scheduleEventSchema>;
export type ScheduleEventReasonInput = z.infer<typeof scheduleEventReasonInputSchema>;
export type ScheduleEventReason = z.infer<typeof scheduleEventReasonSchema>;

export {
  bikePlanParamsSchema,
  planLoadParamsSchema,
  strengthPlanParamsSchema,
  swimmingPlanParamsSchema,
  treadmillPlanParamsSchema,
};
