import type { SQLiteDatabase } from 'expo-sqlite';

import { parseStoredRow, toDbFlag } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import { equipmentPhotoSchema, type EquipmentPhoto } from '@/domain/media/schemas';

type PhotoRow = {
  id: string;
  equipment_id: string;
  relative_path: string;
  caption: string | null;
  sort_order: number;
  is_primary: number;
  created_at: string;
  updated_at: string;
};

function mapPhoto(row: PhotoRow): EquipmentPhoto {
  return parseStoredRow(
    equipmentPhotoSchema,
    {
      id: row.id,
      equipmentId: row.equipment_id,
      relativePath: row.relative_path,
      caption: row.caption,
      sortOrder: row.sort_order,
      isPrimary: row.is_primary === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'фото тренажёра',
  );
}

export async function listEquipmentPhotos(
  db: SQLiteDatabase,
  equipmentId: string,
): Promise<EquipmentPhoto[]> {
  const rows = await db.getAllAsync<PhotoRow>(
    `SELECT * FROM equipment_photos
     WHERE equipment_id = ?
     ORDER BY is_primary DESC, sort_order ASC, created_at ASC`,
    equipmentId,
  );
  return rows.map(mapPhoto);
}

export async function getEquipmentPhoto(
  db: SQLiteDatabase,
  id: string,
): Promise<EquipmentPhoto | null> {
  const row = await db.getFirstAsync<PhotoRow>(
    'SELECT * FROM equipment_photos WHERE id = ? LIMIT 1',
    id,
  );
  return row ? mapPhoto(row) : null;
}

export async function getPrimaryEquipmentPhoto(
  db: SQLiteDatabase,
  equipmentId: string,
): Promise<EquipmentPhoto | null> {
  const row = await db.getFirstAsync<PhotoRow>(
    `SELECT * FROM equipment_photos
     WHERE equipment_id = ? AND is_primary = 1
     LIMIT 1`,
    equipmentId,
  );
  return row ? mapPhoto(row) : null;
}

export async function listEquipmentIdsWithPhotos(
  db: SQLiteDatabase,
): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ equipment_id: string }>(
    'SELECT DISTINCT equipment_id FROM equipment_photos',
  );
  return new Set(rows.map((row) => row.equipment_id));
}

export async function insertEquipmentPhoto(
  db: SQLiteDatabase,
  photo: EquipmentPhoto,
): Promise<EquipmentPhoto> {
  const parsed = equipmentPhotoSchema.parse(photo);
  try {
    await db.withTransactionAsync(async () => {
      if (parsed.isPrimary) {
        await db.runAsync(
          'UPDATE equipment_photos SET is_primary = 0, updated_at = ? WHERE equipment_id = ?',
          parsed.updatedAt,
          parsed.equipmentId,
        );
      }
      await db.runAsync(
        `INSERT INTO equipment_photos (
          id, equipment_id, relative_path, caption, sort_order, is_primary, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        parsed.id,
        parsed.equipmentId,
        parsed.relativePath,
        parsed.caption,
        parsed.sortOrder,
        toDbFlag(parsed.isPrimary),
        parsed.createdAt,
        parsed.updatedAt,
      );
    });
  } catch (error) {
    rethrowConstraint(error, 'Не удалось сохранить фотографию тренажёра.');
  }
  return parsed;
}

export async function updateEquipmentPhoto(
  db: SQLiteDatabase,
  photo: EquipmentPhoto,
): Promise<EquipmentPhoto> {
  const parsed = equipmentPhotoSchema.parse(photo);
  try {
    await db.withTransactionAsync(async () => {
      if (parsed.isPrimary) {
        await db.runAsync(
          `UPDATE equipment_photos
           SET is_primary = 0, updated_at = ?
           WHERE equipment_id = ? AND id != ?`,
          parsed.updatedAt,
          parsed.equipmentId,
          parsed.id,
        );
      }
      const result = await db.runAsync(
        `UPDATE equipment_photos SET
          caption = ?, sort_order = ?, is_primary = ?, updated_at = ?
         WHERE id = ?`,
        parsed.caption,
        parsed.sortOrder,
        toDbFlag(parsed.isPrimary),
        parsed.updatedAt,
        parsed.id,
      );
      if (result.changes === 0) {
        throw new Error('Фотография тренажёра не найдена.');
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'Фотография тренажёра не найдена.') {
      throw error;
    }
    rethrowConstraint(error, 'Не удалось обновить фотографию тренажёра.');
  }
  return parsed;
}

export async function deleteEquipmentPhotoRow(
  db: SQLiteDatabase,
  id: string,
): Promise<EquipmentPhoto | null> {
  const current = await getEquipmentPhoto(db, id);
  if (!current) {
    return null;
  }
  await db.runAsync('DELETE FROM equipment_photos WHERE id = ?', id);
  if (current.isPrimary) {
    const next = await db.getFirstAsync<PhotoRow>(
      `SELECT * FROM equipment_photos
       WHERE equipment_id = ?
       ORDER BY sort_order ASC, created_at ASC
       LIMIT 1`,
      current.equipmentId,
    );
    if (next) {
      await db.runAsync(
        'UPDATE equipment_photos SET is_primary = 1, updated_at = ? WHERE id = ?',
        new Date().toISOString(),
        next.id,
      );
    }
  }
  return current;
}

export async function reorderEquipmentPhotos(
  db: SQLiteDatabase,
  equipmentId: string,
  orderedIds: readonly string[],
  updatedAt: string,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (let index = 0; index < orderedIds.length; index += 1) {
      await db.runAsync(
        `UPDATE equipment_photos
         SET sort_order = ?, updated_at = ?
         WHERE id = ? AND equipment_id = ?`,
        index,
        updatedAt,
        orderedIds[index]!,
        equipmentId,
      );
    }
  });
}
