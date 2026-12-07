import { z } from 'zod';

const optionalCaption = z.string().trim().max(500).nullable();

export const exercisePhotoSchema = z.object({
  id: z.string().uuid(),
  exerciseId: z.string().uuid(),
  relativePath: z.string().trim().min(1).max(500),
  caption: optionalCaption,
  sortOrder: z.number().int().min(0),
  isPrimary: z.boolean(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const equipmentPhotoSchema = z.object({
  id: z.string().uuid(),
  equipmentId: z.string().uuid(),
  relativePath: z.string().trim().min(1).max(500),
  caption: optionalCaption,
  sortOrder: z.number().int().min(0),
  isPrimary: z.boolean(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type ExercisePhoto = z.infer<typeof exercisePhotoSchema>;
export type EquipmentPhoto = z.infer<typeof equipmentPhotoSchema>;
