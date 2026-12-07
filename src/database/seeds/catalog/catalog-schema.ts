import { z } from 'zod';

const stringArray = z.array(z.string());

export const catalogPlaceSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  kind_hint: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  is_demo: z.boolean().optional(),
  address: z.string().nullable().optional(),
  pool_length_meters: z.number().nullable().optional(),
});

export const catalogEquipmentSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  kind_hint: z.string().nullable().optional(),
  compatible_place_keys: stringArray.default([]),
  weight_mode_hint: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  manufacturer: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  serial_number: z.string().nullable().optional(),
  available_weights_kg: z.array(z.number()).nullable().optional(),
  weight_step_kg: z.number().nullable().optional(),
  resistance_levels: z.unknown().nullable().optional(),
  photos: z.array(z.unknown()).default([]),
  is_template: z.boolean().optional(),
  icon_hint: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  is_archived: z.boolean().default(false),
});

export const catalogExerciseSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  aliases: stringArray.default([]),
  load_kind: z.string().min(1),
  category_hint: z.string().nullable().optional(),
  icon_hint: z.string().nullable().optional(),
  primary_muscles: stringArray.default([]),
  secondary_muscles: stringArray.default([]),
  equipment_required_keys: stringArray.default([]),
  equipment_optional_keys: stringArray.default([]),
  equipment_alternative_keys: stringArray.default([]),
  compatible_place_keys: stringArray.default([]),
  description: z.string().nullable().optional(),
  technique: z.string().nullable().optional(),
  precautions: z.string().nullable().optional(),
  contraindications_note: z.string().nullable().optional(),
  difficulty_hint: z.string().nullable().optional(),
  weight_mode_hint: z.string().nullable().optional(),
  implement_count_hint: z.number().nullable().optional(),
  reps_mode_hint: z.string().nullable().optional(),
  side_pattern_hint: z.string().nullable().optional(),
  recording_note: z.string().nullable().optional(),
  recommended_params: z.record(z.string(), z.unknown()).nullable().optional(),
  photos: z.array(z.unknown()).default([]),
  is_favorite: z.boolean().default(false),
  is_archived: z.boolean().default(false),
  notes: z.string().nullable().optional(),
});

export const portableCatalogSchema = z.object({
  format: z.literal('fitmind-portable-catalog'),
  schema_version: z.number().int().positive(),
  catalog_version: z.string().min(1),
  description: z.string().optional(),
  mapping_rules: z.array(z.string()).optional(),
  counts: z.record(z.string(), z.unknown()).optional(),
  places: z.array(catalogPlaceSchema),
  equipment: z.array(catalogEquipmentSchema),
  exercises: z.array(catalogExerciseSchema),
});

export type PortableCatalog = z.infer<typeof portableCatalogSchema>;
export type CatalogExercise = z.infer<typeof catalogExerciseSchema>;
export type CatalogEquipment = z.infer<typeof catalogEquipmentSchema>;
export type CatalogPlace = z.infer<typeof catalogPlaceSchema>;

export type CatalogValidationIssue = {
  path: string;
  message: string;
};

export function validatePortableCatalog(raw: unknown): {
  catalog: PortableCatalog | null;
  issues: CatalogValidationIssue[];
} {
  const parsed = portableCatalogSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      catalog: null,
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.join('.') || '(root)',
        message: issue.message,
      })),
    };
  }

  const issues: CatalogValidationIssue[] = [];
  const exerciseKeys = new Set<string>();
  const equipmentKeys = new Set<string>();
  const placeKeys = new Set<string>();

  for (const place of parsed.data.places) {
    if (placeKeys.has(place.key)) {
      issues.push({ path: `places.${place.key}`, message: 'Дублирующий ключ места.' });
    }
    placeKeys.add(place.key);
  }
  for (const item of parsed.data.equipment) {
    if (equipmentKeys.has(item.key)) {
      issues.push({ path: `equipment.${item.key}`, message: 'Дублирующий ключ оборудования.' });
    }
    equipmentKeys.add(item.key);
  }
  for (const exercise of parsed.data.exercises) {
    if (exerciseKeys.has(exercise.key)) {
      issues.push({ path: `exercises.${exercise.key}`, message: 'Дублирующий ключ упражнения.' });
    }
    exerciseKeys.add(exercise.key);

    for (const key of [
      ...exercise.equipment_required_keys,
      ...exercise.equipment_optional_keys,
      ...exercise.equipment_alternative_keys,
    ]) {
      if (!equipmentKeys.has(key)) {
        issues.push({
          path: `exercises.${exercise.key}`,
          message: `Ссылка на неизвестное оборудование «${key}».`,
        });
      }
    }
    for (const key of exercise.compatible_place_keys) {
      if (!placeKeys.has(key)) {
        issues.push({
          path: `exercises.${exercise.key}`,
          message: `Ссылка на неизвестное место «${key}».`,
        });
      }
    }
  }

  return { catalog: parsed.data, issues };
}
