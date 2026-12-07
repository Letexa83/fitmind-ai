import { z } from 'zod';

const optionalText = (max: number) => z.string().trim().max(max).nullable();

export const equipmentSchema = z
  .object({
    id: z.string().uuid(),
    catalogKey: z
      .string()
      .trim()
      .regex(/^[a-z0-9_]+$/)
      .max(64)
      .nullable(),
    name: z.string().trim().min(1).max(200),
    manufacturer: optionalText(200),
    model: optionalText(200),
    gymName: optionalText(200),
    locationLabel: optionalText(200),
    seatPosition: optionalText(200),
    backrestPosition: optionalText(200),
    handleSettings: optionalText(500),
    weightMinKg: z.number().min(0).max(1000).nullable(),
    weightMaxKg: z.number().min(0).max(1000).nullable(),
    weightStepKg: z.number().positive().max(100).nullable(),
    availableWeightsKg: z.array(z.number().positive().max(1000)).max(200),
    comments: optionalText(2000),
    isArchived: z.boolean(),
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
  })
  .superRefine((value, context) => {
    if (
      value.weightMinKg !== null &&
      value.weightMaxKg !== null &&
      value.weightMaxKg < value.weightMinKg
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Верхняя граница веса не может быть меньше нижней.',
        path: ['weightMaxKg'],
      });
    }

    const uniqueWeights = new Set(value.availableWeightsKg);
    if (uniqueWeights.size !== value.availableWeightsKg.length) {
      context.addIssue({
        code: 'custom',
        message: 'Доступные веса не должны повторяться.',
        path: ['availableWeightsKg'],
      });
    }
  });

export const exerciseEquipmentLinkSchema = z.object({
  exerciseId: z.string().uuid(),
  equipmentId: z.string().uuid(),
  createdAt: z.string().min(1),
});

export type Equipment = z.infer<typeof equipmentSchema>;
export type ExerciseEquipmentLink = z.infer<typeof exerciseEquipmentLinkSchema>;
