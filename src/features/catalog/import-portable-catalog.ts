import type { SQLiteDatabase } from 'expo-sqlite';

import { setAppDataFlag } from '@/database/repositories/app-data-flags-repository';
import {
  getEquipmentByCatalogKey,
  insertEquipment,
  linkExerciseEquipment,
  listEquipmentForExercise,
  unlinkExerciseEquipment,
  updateEquipment,
} from '@/database/repositories/equipment-repository';
import {
  getExerciseByCatalogKey,
  insertExercise,
  updateExercise,
} from '@/database/repositories/exercises-repository';
import {
  inferExerciseCategory,
  mapIconHint,
  mapLoadKind,
  mapPrimaryAndSecondaryMuscles,
} from '@/database/seeds/catalog/catalog-mapping';
import {
  validatePortableCatalog,
  type CatalogExercise,
  type CatalogValidationIssue,
  type PortableCatalog,
} from '@/database/seeds/catalog/catalog-schema';
import type { DumbbellWeightMode } from '@/domain/exercises/constants';
import type { Equipment } from '@/domain/equipment/schemas';
import type { ExerciseMuscle } from '@/domain/exercises/schemas';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

export const CATALOG_IMPORT_FLAG = 'catalog.fitmind_v1.imported';

export type CatalogImportSkip = {
  key: string;
  reason: string;
};

export type CatalogImportResult = {
  catalogVersion: string;
  exercisesCreated: number;
  exercisesUpdated: number;
  equipmentCreated: number;
  equipmentUpdated: number;
  linksCreated: number;
  placesSkipped: number;
  skipped: CatalogValidationIssue[];
  importSkips: CatalogImportSkip[];
  unmappedMuscles: string[];
};

function clip(text: string | null | undefined, max: number): string | null {
  if (!text) {
    return null;
  }
  const trimmed = text.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1)}…`;
}

function joinNotes(parts: (string | null | undefined)[]): string | null {
  const lines = parts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part && part.length > 0));
  if (lines.length === 0) {
    return null;
  }
  return clip(lines.join('\n\n'), 2000);
}

function buildTechniqueDescription(exercise: CatalogExercise): string | null {
  return joinNotes([exercise.description, exercise.technique]);
}

function buildTechniqueNotes(exercise: CatalogExercise): string | null {
  const alt =
    exercise.equipment_alternative_keys.length > 0
      ? `Альтернативное оборудование (ключ): ${exercise.equipment_alternative_keys.join(', ')}.`
      : null;
  const places =
    exercise.compatible_place_keys.length > 0
      ? `Совместимые типы мест (шаблон): ${exercise.compatible_place_keys.join(', ')}.`
      : null;
  const difficulty = exercise.difficulty_hint
    ? `Сложность (справочно): ${exercise.difficulty_hint}.`
    : null;
  const aliases =
    exercise.aliases.length > 0 ? `Также называют: ${exercise.aliases.join('; ')}.` : null;
  return joinNotes([
    exercise.precautions,
    exercise.contraindications_note,
    exercise.notes,
    exercise.recording_note,
    difficulty,
    aliases,
    places,
    alt,
  ]);
}

function recommendedRest(exercise: CatalogExercise): number | null {
  const params = exercise.recommended_params;
  if (!params || typeof params !== 'object') {
    return null;
  }
  const value = params.rest_seconds;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  const seconds = Math.round(value);
  if (seconds < 0 || seconds > 3600) {
    return null;
  }
  return seconds;
}

export function prepareCatalogImport(raw: unknown): {
  catalog: PortableCatalog | null;
  issues: CatalogValidationIssue[];
} {
  return validatePortableCatalog(raw);
}

export async function importPortableCatalog(
  db: SQLiteDatabase,
  raw: unknown,
): Promise<CatalogImportResult> {
  const { catalog, issues } = prepareCatalogImport(raw);
  if (!catalog) {
    throw new Error(
      `Каталог не прошёл валидацию (${issues.length}). Импорт не начат.`,
    );
  }
  // Места не создаём как сущности; битые ссылки на места — предупреждение, не блокер.
  const hardIssues = issues.filter(
    (issue) => !issue.message.includes('неизвестное место'),
  );
  if (hardIssues.length > 0) {
    throw new Error(
      `Каталог содержит ${hardIssues.length} ошибок ссылок/ключей. Импорт не начат.`,
    );
  }

  const importSkips: CatalogImportSkip[] = [];
  const unmappedMuscles = new Set<string>();
  let exercisesCreated = 0;
  let exercisesUpdated = 0;
  let equipmentCreated = 0;
  let equipmentUpdated = 0;
  let linksCreated = 0;

  const equipmentIdByKey = new Map<string, string>();

  await db.withTransactionAsync(async () => {
    for (const item of catalog.equipment) {
      const comments = joinNotes([
        '[Шаблон каталога — не подтверждённая физическая единица]',
        item.description,
        item.notes,
        item.compatible_place_keys.length > 0
          ? `Совместимые типы мест: ${item.compatible_place_keys.join(', ')}.`
          : null,
        item.kind_hint ? `Тип (hint): ${item.kind_hint}.` : null,
      ]);

      const existing = await getEquipmentByCatalogKey(db, item.key);
      const now = nowIsoUtc();
      if (existing) {
        const updated = await updateEquipment(db, {
          ...existing,
          name: item.name.slice(0, 200),
          comments,
          isArchived: item.is_archived,
          // Не выдумываем производителя/веса/шаг.
          manufacturer: null,
          model: null,
          weightMinKg: null,
          weightMaxKg: null,
          weightStepKg: null,
          availableWeightsKg: [],
          updatedAt: now,
        });
        equipmentIdByKey.set(item.key, updated.id);
        equipmentUpdated += 1;
      } else {
        const created = await insertEquipment(db, {
          id: createId(),
          catalogKey: item.key,
          name: item.name.slice(0, 200),
          manufacturer: null,
          model: null,
          gymName: null,
          locationLabel: null,
          seatPosition: null,
          backrestPosition: null,
          handleSettings: null,
          weightMinKg: null,
          weightMaxKg: null,
          weightStepKg: null,
          availableWeightsKg: [],
          comments,
          isArchived: item.is_archived,
          createdAt: now,
          updatedAt: now,
        });
        equipmentIdByKey.set(item.key, created.id);
        equipmentCreated += 1;
      }
    }

    for (const exercise of catalog.exercises) {
      const loadKind = mapLoadKind(exercise.load_kind);
      if (!loadKind) {
        importSkips.push({
          key: exercise.key,
          reason: `Неподдерживаемый load_kind «${exercise.load_kind}».`,
        });
        continue;
      }

      const category = inferExerciseCategory({
        loadKind,
        requiredKeys: exercise.equipment_required_keys,
        optionalKeys: exercise.equipment_optional_keys,
      });
      const musclesMapped = mapPrimaryAndSecondaryMuscles({
        primary: exercise.primary_muscles,
        secondary: exercise.secondary_muscles,
        loadKind,
      });
      for (const label of musclesMapped.unmapped) {
        unmappedMuscles.add(label);
      }

      const muscles: ExerciseMuscle[] = [
        { muscleGroup: musclesMapped.primary, role: 'primary' },
        ...musclesMapped.secondary.slice(0, 11).map((muscleGroup) => ({
          muscleGroup,
          role: 'secondary' as const,
        })),
      ];

      const iconKey = mapIconHint(exercise.icon_hint, category, loadKind);
      const dumbbellWeightMode: DumbbellWeightMode | null =
        category === 'dumbbells'
          ? exercise.weight_mode_hint === 'pair_total'
            ? 'pair_total'
            : 'per_dumbbell'
          : null;

      const payloadBase = {
        catalogKey: exercise.key,
        name: exercise.name.slice(0, 200),
        category,
        loadKind,
        techniqueDescription: buildTechniqueDescription(exercise),
        techniqueNotes: buildTechniqueNotes(exercise),
        recommendedRestSeconds: recommendedRest(exercise),
        dumbbellWeightMode,
        iconKey,
        isArchived: exercise.is_archived,
        isSystem: true,
        muscles,
      };

      const existing = await getExerciseByCatalogKey(db, exercise.key);
      const now = nowIsoUtc();
      let exerciseId: string;

      if (existing) {
        const updated = await updateExercise(db, {
          ...existing,
          ...payloadBase,
          // Сохраняем избранное пользователя.
          isFavorite: existing.isFavorite,
          isSystem: existing.isSystem,
          updatedAt: now,
        });
        exerciseId = updated.id;
        exercisesUpdated += 1;
      } else {
        const created = await insertExercise(db, {
          id: createId(),
          ...payloadBase,
          isFavorite: exercise.is_favorite,
          createdAt: now,
          updatedAt: now,
        });
        exerciseId = created.id;
        exercisesCreated += 1;
      }

      const desiredKeys = [
        ...new Set([
          ...exercise.equipment_required_keys,
          ...exercise.equipment_optional_keys,
        ]),
      ];
      const linked = await listEquipmentForExercise(db, exerciseId);
      const linkedByCatalog = new Map<string, Equipment>();
      for (const item of linked) {
        if (item.catalogKey) {
          linkedByCatalog.set(item.catalogKey, item);
        }
      }

      for (const key of desiredKeys) {
        const equipmentId = equipmentIdByKey.get(key);
        if (!equipmentId) {
          importSkips.push({
            key: exercise.key,
            reason: `Нет оборудования «${key}» для связи.`,
          });
          continue;
        }
        if (linkedByCatalog.has(key)) {
          continue;
        }
        await linkExerciseEquipment(db, {
          exerciseId,
          equipmentId,
          createdAt: now,
        });
        linksCreated += 1;
      }

      for (const [key, item] of linkedByCatalog) {
        if (!desiredKeys.includes(key)) {
          // Не рвём связи с пользовательским оборудованием без catalog_key.
          if (item.catalogKey) {
            await unlinkExerciseEquipment(db, exerciseId, item.id);
          }
        }
      }
    }

    await setAppDataFlag(db, CATALOG_IMPORT_FLAG, catalog.catalog_version, nowIsoUtc());
  });

  const fkRows = await db.getAllAsync<{ table: string; rowid: number }>('PRAGMA foreign_key_check');
  if (fkRows.length > 0) {
    throw new Error(`Импорт нарушил внешние ключи (${fkRows.length}).`);
  }
  const integrity = await db.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
  if (!integrity || integrity.integrity_check !== 'ok') {
    throw new Error(`Импорт: integrity_check = ${integrity?.integrity_check ?? 'null'}.`);
  }

  return {
    catalogVersion: catalog.catalog_version,
    exercisesCreated,
    exercisesUpdated,
    equipmentCreated,
    equipmentUpdated,
    linksCreated,
    placesSkipped: catalog.places.length,
    skipped: issues,
    importSkips,
    unmappedMuscles: [...unmappedMuscles].sort((a, b) => a.localeCompare(b, 'ru')),
  };
}
