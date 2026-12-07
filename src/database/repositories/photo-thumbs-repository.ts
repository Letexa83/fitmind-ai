import type { SQLiteDatabase } from 'expo-sqlite';

type ThumbRow = {
  owner_id: string;
  relative_path: string;
  is_primary: number;
  sort_order: number;
};

export type EntityPhotoThumbInfo = {
  relativePath: string | null;
  photoCount: number;
};

/**
 * Primary path, иначе первая по sort_order. Счётчик всех фото.
 * Не проверяет наличие файла на диске — это делает UI через media-service.
 */
export async function mapExercisePhotoThumbs(
  db: SQLiteDatabase,
  exerciseIds: readonly string[],
): Promise<Record<string, EntityPhotoThumbInfo>> {
  return mapOwnerPhotoThumbs(db, 'exercise_photos', 'exercise_id', exerciseIds);
}

export async function mapEquipmentPhotoThumbs(
  db: SQLiteDatabase,
  equipmentIds: readonly string[],
): Promise<Record<string, EntityPhotoThumbInfo>> {
  return mapOwnerPhotoThumbs(db, 'equipment_photos', 'equipment_id', equipmentIds);
}

/** @deprecated используйте mapExercisePhotoThumbs */
export async function mapPrimaryExercisePhotoPaths(
  db: SQLiteDatabase,
  exerciseIds: readonly string[],
): Promise<Record<string, string>> {
  const map = await mapExercisePhotoThumbs(db, exerciseIds);
  const out: Record<string, string> = {};
  for (const [id, info] of Object.entries(map)) {
    if (info.relativePath) {
      out[id] = info.relativePath;
    }
  }
  return out;
}

/** @deprecated используйте mapEquipmentPhotoThumbs */
export async function mapPrimaryEquipmentPhotoPaths(
  db: SQLiteDatabase,
  equipmentIds: readonly string[],
): Promise<Record<string, string>> {
  const map = await mapEquipmentPhotoThumbs(db, equipmentIds);
  const out: Record<string, string> = {};
  for (const [id, info] of Object.entries(map)) {
    if (info.relativePath) {
      out[id] = info.relativePath;
    }
  }
  return out;
}

/**
 * Приоритет для карточки сессии: оборудование → упражнение.
 */
export function resolvePreferredThumb(input: {
  equipment?: EntityPhotoThumbInfo | null;
  exercise?: EntityPhotoThumbInfo | null;
}): { relativePath: string | null; photoCount: number } {
  if (input.equipment?.relativePath) {
    return {
      relativePath: input.equipment.relativePath,
      photoCount:
        (input.equipment.photoCount ?? 0) + (input.exercise?.photoCount ?? 0),
    };
  }
  if (input.exercise?.relativePath) {
    return {
      relativePath: input.exercise.relativePath,
      photoCount:
        (input.equipment?.photoCount ?? 0) + (input.exercise.photoCount ?? 0),
    };
  }
  return {
    relativePath: null,
    photoCount: (input.equipment?.photoCount ?? 0) + (input.exercise?.photoCount ?? 0),
  };
}

async function mapOwnerPhotoThumbs(
  db: SQLiteDatabase,
  table: 'exercise_photos' | 'equipment_photos',
  ownerColumn: 'exercise_id' | 'equipment_id',
  ownerIds: readonly string[],
): Promise<Record<string, EntityPhotoThumbInfo>> {
  const result: Record<string, EntityPhotoThumbInfo> = {};
  for (const id of ownerIds) {
    result[id] = { relativePath: null, photoCount: 0 };
  }
  if (ownerIds.length === 0) {
    return result;
  }

  const placeholders = ownerIds.map(() => '?').join(', ');
  const rows = await db.getAllAsync<ThumbRow>(
    `SELECT ${ownerColumn} AS owner_id, relative_path, is_primary, sort_order
     FROM ${table}
     WHERE ${ownerColumn} IN (${placeholders})
     ORDER BY is_primary DESC, sort_order ASC`,
    ...ownerIds,
  );

  for (const row of rows) {
    const current = result[row.owner_id] ?? { relativePath: null, photoCount: 0 };
    current.photoCount += 1;
    if (!current.relativePath) {
      current.relativePath = row.relative_path;
    }
    result[row.owner_id] = current;
  }
  return result;
}
