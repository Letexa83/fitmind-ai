import { z } from 'zod';

import { roundWeightKg } from '@/utils/number-input';

const weightKgSchema = z
  .number()
  .min(30)
  .max(300)
  .transform((value) => roundWeightKg(value));

export const bodyMeasurementSchema = z.object({
  id: z.string().uuid(),
  measuredAt: z.string().min(1),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weightKg: weightKgSchema.nullable(),
  waistCm: z.number().min(40).max(200).nullable(),
  chestCm: z.number().min(40).max(200).nullable(),
  bicepsCm: z.number().min(15).max(80).nullable(),
  bodyFatPercent: z.number().min(1).max(70).nullable(),
  comment: z.string().max(1000).nullable(),
  createdAt: z.string().min(1),
});

export type BodyMeasurement = z.infer<typeof bodyMeasurementSchema>;
