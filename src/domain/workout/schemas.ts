import { z } from 'zod';

import { LOAD_KINDS } from '@/domain/exercises/constants';
import { planLoadParamsSchema } from '@/domain/programs/load-params';
import {
  CARDIO_SESSION_STATUSES,
  CARDIO_TOTALS_SOURCES,
  PLAN_SNAPSHOT_SCHEMA_VERSION,
  REST_TIMER_STATUSES,
  STRENGTH_SET_STATUSES,
  STRENGTH_SET_TYPES,
  VALUE_ORIGINS,
  WEIGHT_ACCOUNTING_MODES,
  WORKOUT_ITEM_ADD_SOURCES,
  WORKOUT_ITEM_STATUSES,
  WORKOUT_SESSION_EVENT_TYPES,
  WORKOUT_SESSION_SOURCES,
  WORKOUT_SESSION_STATUSES,
} from '@/domain/workout/constants';
import { SWIM_STROKES } from '@/domain/programs/constants';

const optionalText = (max: number) => z.string().trim().max(max).nullable();
const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const workoutSessionSourceSchema = z.enum(WORKOUT_SESSION_SOURCES);
export const workoutSessionStatusSchema = z.enum(WORKOUT_SESSION_STATUSES);
export const workoutItemStatusSchema = z.enum(WORKOUT_ITEM_STATUSES);
export const workoutItemAddSourceSchema = z.enum(WORKOUT_ITEM_ADD_SOURCES);
export const strengthSetTypeSchema = z.enum(STRENGTH_SET_TYPES);
export const strengthSetStatusSchema = z.enum(STRENGTH_SET_STATUSES);
export const valueOriginSchema = z.enum(VALUE_ORIGINS);
export const weightAccountingModeSchema = z.enum(WEIGHT_ACCOUNTING_MODES);
export const workoutSessionEventTypeSchema = z.enum(WORKOUT_SESSION_EVENT_TYPES);
export const restTimerStatusSchema = z.enum(REST_TIMER_STATUSES);

export const planSnapshotItemSchema = z.object({
  logicalItemId: z.string().uuid(),
  sourceTemplateItemId: z.string().uuid().nullable(),
  exerciseId: z.string().uuid(),
  equipmentId: z.string().uuid().nullable(),
  exerciseName: z.string().min(1).max(200),
  loadKind: z.enum(LOAD_KINDS),
  sortOrder: z.number().int().min(0).max(10000),
  muscleGroupsJson: z.string().min(2).nullable(),
  equipmentSnapshotJson: z.string().min(2).nullable(),
  planParams: planLoadParamsSchema,
  notes: optionalText(1000),
});

export const planSnapshotSchema = z.object({
  schemaVersion: z.literal(PLAN_SNAPSHOT_SCHEMA_VERSION),
  capturedAt: z.string().min(1),
  programId: z.string().uuid().nullable(),
  programName: z.string().min(1).max(200).nullable(),
  programVersionId: z.string().uuid().nullable(),
  programVersionNumber: z.number().int().min(1).nullable(),
  planningCycleId: z.string().uuid().nullable(),
  planningCycleNumber: z.number().int().min(1).nullable(),
  workoutTemplateId: z.string().uuid().nullable(),
  logicalTemplateId: z.string().uuid().nullable(),
  templateName: z.string().min(1).max(200).nullable(),
  scheduledWorkoutId: z.string().uuid().nullable(),
  scheduledLocalDate: localDateSchema.nullable(),
  /** Снимок политики отдыха версии программы на момент старта (не меняется задним числом). */
  restPolicy: z
    .object({
      autoStartRestTimer: z.boolean().nullable(),
      workingRestSeconds: z.number().int().min(15).max(3600).nullable(),
      warmupRestSeconds: z.number().int().min(15).max(3600).nullable(),
    })
    .nullable()
    .optional(),
  items: z.array(planSnapshotItemSchema),
});

export type PlanSnapshot = z.infer<typeof planSnapshotSchema>;
export type PlanSnapshotItem = z.infer<typeof planSnapshotItemSchema>;

export const workoutSessionSchema = z.object({
  id: z.string().uuid(),
  scheduledWorkoutId: z.string().uuid().nullable(),
  programId: z.string().uuid().nullable(),
  programVersionId: z.string().uuid().nullable(),
  planningCycleId: z.string().uuid().nullable(),
  workoutTemplateId: z.string().uuid().nullable(),
  logicalTemplateId: z.string().uuid().nullable(),
  title: z.string().trim().min(1).max(200),
  source: workoutSessionSourceSchema,
  status: workoutSessionStatusSchema,
  planSnapshot: planSnapshotSchema,
  localDate: localDateSchema,
  timezone: z.string().trim().min(1).max(64),
  startedAt: z.string().min(1),
  endedAt: z.string().min(1).nullable(),
  durationSeconds: z.number().int().min(0).nullable(),
  pauseDurationSeconds: z.number().int().min(0).nullable(),
  overallDifficulty: z.number().int().min(1).max(10).nullable(),
  comments: optionalText(4000),
  earlyEndReason: optionalText(500),
  sequenceAdvanced: z.boolean(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type WorkoutSession = z.infer<typeof workoutSessionSchema>;

export const workoutItemSchema = z.object({
  id: z.string().uuid(),
  workoutSessionId: z.string().uuid(),
  exerciseId: z.string().uuid(),
  equipmentId: z.string().uuid().nullable(),
  sourceTemplateItemId: z.string().uuid().nullable(),
  logicalItemId: z.string().uuid(),
  exerciseNameSnapshot: z.string().min(1).max(200),
  loadKind: z.enum(LOAD_KINDS),
  muscleGroupsJson: z.string().min(2).nullable(),
  equipmentSnapshotJson: z.string().min(2).nullable(),
  planParamsJson: z.string().min(2),
  actualParamsJson: z.string().min(2).nullable(),
  planSortOrder: z.number().int().min(0).max(10000),
  actualSortOrder: z.number().int().min(0).max(10000),
  status: workoutItemStatusSchema,
  addSource: workoutItemAddSourceSchema,
  skipOrReplaceReason: optionalText(500),
  comment: optionalText(2000),
  replacesItemId: z.string().uuid().nullable(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type WorkoutItem = z.infer<typeof workoutItemSchema>;

export const strengthSetSchema = z.object({
  id: z.string().uuid(),
  workoutItemId: z.string().uuid(),
  setIndex: z.number().int().min(1).max(100),
  setType: strengthSetTypeSchema,
  planWeightKg: z.number().min(0).max(1000).nullable(),
  planMinReps: z.number().int().min(1).max(200).nullable(),
  planMaxReps: z.number().int().min(1).max(200).nullable(),
  actualWeightKg: z.number().min(0).max(1000).nullable(),
  actualReps: z.number().int().min(0).max(500).nullable(),
  weightOrigin: valueOriginSchema,
  repsOrigin: valueOriginSchema,
  weightAccountingMode: weightAccountingModeSchema,
  implementCount: z.number().int().min(1).max(4).nullable(),
  side: z.enum(['LEFT', 'RIGHT', 'BOTH', 'NA']).nullable(),
  rir: z.number().int().min(0).max(3).nullable(),
  rirIsFourPlus: z.boolean(),
  subjectiveEffort: z.enum(['EASY', 'COMFORTABLE', 'HARD', 'LIMIT']).nullable(),
  status: strengthSetStatusSchema,
  equipmentId: z.string().uuid().nullable(),
  equipmentSnapshotJson: z.string().min(2).nullable(),
  performedAt: z.string().min(1).nullable(),
  comment: optionalText(1000),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type StrengthSet = z.infer<typeof strengthSetSchema>;

export const cardioSessionStatusSchema = z.enum(CARDIO_SESSION_STATUSES);
export const cardioTotalsSourceSchema = z.enum(CARDIO_TOTALS_SOURCES);

export const cardioSessionSchema = z.object({
  id: z.string().uuid(),
  workoutItemId: z.string().uuid(),
  loadKind: z.enum(['swimming', 'bike', 'treadmill']),
  planParamsJson: z.string().min(2).nullable(),
  actualParamsJson: z.string().min(2),
  totalsSource: cardioTotalsSourceSchema,
  status: cardioSessionStatusSchema,
  performedAt: z.string().min(1).nullable(),
  comment: optionalText(2000),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type CardioSession = z.infer<typeof cardioSessionSchema>;

export const cardioIntervalSchema = z.object({
  id: z.string().uuid(),
  cardioSessionId: z.string().uuid(),
  sortOrder: z.number().int().min(0).max(500),
  title: z.string().trim().max(120).nullable(),
  distanceMeters: z.number().min(0).max(100000).nullable(),
  durationSeconds: z.number().int().min(0).max(86400).nullable(),
  stroke: z.enum(SWIM_STROKES).nullable(),
  intensity: z.number().int().min(1).max(10).nullable(),
  fatigue: z.number().int().min(1).max(5).nullable(),
  comment: optionalText(1000),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type CardioInterval = z.infer<typeof cardioIntervalSchema>;

export const workoutSessionEventSchema = z.object({
  id: z.string().uuid(),
  workoutSessionId: z.string().uuid(),
  eventType: workoutSessionEventTypeSchema,
  occurredAt: z.string().min(1),
  payloadJson: z.string().min(2).nullable(),
  comment: optionalText(2000),
  createdAt: z.string().min(1),
});

export type WorkoutSessionEvent = z.infer<typeof workoutSessionEventSchema>;

export const restTimerSchema = z.object({
  id: z.string().uuid(),
  workoutSessionId: z.string().uuid(),
  strengthSetId: z.string().uuid().nullable(),
  status: restTimerStatusSchema,
  startedAt: z.string().min(1).nullable(),
  endsAt: z.string().min(1).nullable(),
  remainingMsWhenPaused: z.number().int().min(0).nullable(),
  durationMs: z.number().int().min(0),
  updatedAt: z.string().min(1),
});

export type RestTimer = z.infer<typeof restTimerSchema>;
