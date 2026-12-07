import { z } from 'zod';

import { DUMBBELL_WEIGHT_MODES } from '@/domain/exercises/constants';
import { SWIM_STROKES, TREADMILL_MODES } from '@/domain/programs/constants';

const optionalNote = z.string().trim().max(1000).nullable();

export const strengthPlanParamsSchema = z
  .object({
    kind: z.literal('strength'),
    sets: z.number().int().min(0).max(30),
    minReps: z.number().int().min(1).max(200),
    maxReps: z.number().int().min(1).max(200),
    weightKg: z.number().min(0).max(1000).nullable(),
    /** Отдых после рабочего; null = как в программе / общих. */
    restSeconds: z.number().int().min(0).max(3600).nullable(),
    /** Отдых после разминки; null = наследовать. */
    warmupRestSeconds: z.number().int().min(0).max(3600).nullable().optional(),
    /** null/undefined = наследовать автозапуск. */
    autoStartRestTimer: z.boolean().nullable().optional(),
    targetRir: z.number().int().min(0).max(10).nullable(),
    dumbbellWeightMode: z.enum(DUMBBELL_WEIGHT_MODES).nullable(),
    notes: optionalNote,
    freeForm: z.boolean().optional(),
  })
  .superRefine((value, context) => {
    if (value.maxReps < value.minReps) {
      context.addIssue({
        code: 'custom',
        message: 'Максимум повторений не может быть меньше минимума.',
        path: ['maxReps'],
      });
    }
  });

export const swimmingPlanParamsSchema = z
  .object({
    kind: z.literal('swimming'),
    /** null — нет цели (FREE/ADDED freeForm); у плановых шаблонов обычно задана. */
    distanceMeters: z.number().int().min(1).max(20000).nullable(),
    durationSeconds: z.number().int().min(1).max(86400).nullable(),
    poolLengthMeters: z.number().int().min(1).max(100),
    stroke: z.enum(SWIM_STROKES),
    targetIntensity: z.number().int().min(1).max(10).nullable(),
    notes: optionalNote,
    /** Свободное упражнение без жёсткой цели в сессии. */
    freeForm: z.boolean().optional(),
  })
  .superRefine((value, context) => {
    if (
      value.freeForm !== true &&
      value.distanceMeters == null &&
      value.durationSeconds == null
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Укажите плановую дистанцию или продолжительность.',
        path: ['distanceMeters'],
      });
    }
  });

export const bikePlanParamsSchema = z
  .object({
    kind: z.literal('bike'),
    distanceMeters: z.number().int().min(1).max(500000).nullable(),
    durationSeconds: z.number().int().min(1).max(86400).nullable(),
    resistanceLevel: z.number().int().min(1).max(40).nullable(),
    targetIntensity: z.number().int().min(1).max(10).nullable(),
    notes: optionalNote,
    freeForm: z.boolean().optional(),
  })
  .superRefine((value, context) => {
    if (
      value.freeForm !== true &&
      value.distanceMeters == null &&
      value.durationSeconds == null
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Укажите плановую дистанцию или продолжительность.',
        path: ['distanceMeters'],
      });
    }
  });

export const treadmillPlanParamsSchema = z
  .object({
    kind: z.literal('treadmill'),
    distanceMeters: z.number().min(1).max(500000).nullable(),
    durationSeconds: z.number().int().min(1).max(86400).nullable(),
    mode: z.enum(TREADMILL_MODES),
    targetSpeedKmh: z.number().min(0).max(40).nullable(),
    inclinePercent: z.number().min(-30).max(40).nullable(),
    targetIntensity: z.number().int().min(1).max(10).nullable(),
    notes: optionalNote,
    freeForm: z.boolean().optional(),
  })
  .superRefine((value, context) => {
    if (
      value.freeForm !== true &&
      value.distanceMeters == null &&
      value.durationSeconds == null
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Укажите плановую дистанцию или продолжительность.',
        path: ['distanceMeters'],
      });
    }
  });

export const planLoadParamsSchema = z.discriminatedUnion('kind', [
  strengthPlanParamsSchema,
  swimmingPlanParamsSchema,
  bikePlanParamsSchema,
  treadmillPlanParamsSchema,
]);

export type StrengthPlanParams = z.infer<typeof strengthPlanParamsSchema>;
export type SwimmingPlanParams = z.infer<typeof swimmingPlanParamsSchema>;
export type BikePlanParams = z.infer<typeof bikePlanParamsSchema>;
export type TreadmillPlanParams = z.infer<typeof treadmillPlanParamsSchema>;
export type PlanLoadParams = z.infer<typeof planLoadParamsSchema>;
