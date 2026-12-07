import type { SQLiteDatabase } from 'expo-sqlite';

import { parseStoredRow, toDbFlag } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import { exercisePhotoSchema, type ExercisePhoto } from '@/domain/media/schemas';

type PhotoRow = {
  id: string;
  exercise_id: string;
  relative_path: string;
  caption: string | null;
  sort_order: number;
  is_primary: number;
  created_at: string;
  updated_at: string;
};

function mapPhoto(row: PhotoRow): ExercisePhoto {
  return parseStoredRow(
    exercisePhotoSchema,
    {
      id: row.id,
      exerciseId: row.exercise_id,
      relativePath: row.relative_path,
      caption: row.caption,
      sortOrder: row.sort_order,
      isPrimary: row.is_primary === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'фото упражнения',
  );
}

export async function listExercisePhotos(
  db: SQLiteDatabase,
  exerciseId: string,
): Promise<ExercisePhoto[]> {
  const rows = await db.getAllAsync<PhotoRow>(
    `SELECT * FROM exercise_photos
     WHERE exercise_id = ?
     ORDER BY is_primary DESC, sort_order ASC, created_at ASC`,
    exerciseId,
  );
  return rows.map(mapPhoto);
}

export async function getExercisePhoto(
  db: SQLiteDatabase,
  id: string,
): Promise<ExercisePhoto | null> {
  const row = await db.getFirstAsync<PhotoRow>(
    'SELECT * FROM exercise_photos WHERE id = ? LIMIT 1',
    id,
  );
  return row ? mapPhoto(row) : null;
}

export async function getPrimaryExercisePhoto(
  db: SQLiteDatabase,
  exerciseId: string,
): Promise<ExercisePhoto | null> {
  const row = await db.getFirstAsync<PhotoRow>(
    `SELECT * FROM exercise_photos
     WHERE exercise_id = ? AND is_primary = 1
     LIMIT 1`,
    exerciseId,
  );
  return row ? mapPhoto(row) : null;
}

export async function listExerciseIdsWithPhotos(
  db: SQLiteDatabase,
): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ exercise_id: string }>(
    'SELECT DISTINCT exercise_id FROM exercise_photos',
  );
  return new Set(rows.map((row) => row.exercise_id));
}

export async function insertExercisePhoto(
  db: SQLiteDatabase,
  photo: ExercisePhoto,
): Promise<ExercisePhoto> {
  const parsed = exercisePhotoSchema.parse(photo);
  try {
    await db.withTransactionAsync(async () => {
      if (parsed.isPrimary) {
        await db.runAsync(
          'UPDATE exercise_photos SET is_primary = 0, updated_at = ? WHERE exercise_id = ?',
          parsed.updatedAt,
          parsed.exerciseId,
        );
      }
      await db.runAsync(
        `INSERT INTO exercise_photos (
          id, exercise_id, relative_path, caption, sort_order, is_primary, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        parsed.id,
        parsed.exerciseId,
        parsed.relativePath,
        parsed.caption,
        parsed.sortOrder,
        toDbFlag(parsed.isPrimary),
        parsed.createdAt,
        parsed.updatedAt,
      );
    });
  } catch (error) {
    rethrowConstraint(error, 'Не удалось сохранить фотографию упражнения.');
  }
  return parsed;
}

export async function updateExercisePhoto(
  db: SQLiteDatabase,
  photo: ExercisePhoto,
): Promise<ExercisePhoto> {
  const parsed = exercisePhotoSchema.parse(photo);
  try {
    await db.withTransactionAsync(async () => {
      if (parsed.isPrimary) {
        await db.runAsync(
          `UPDATE exercise_photos
           SET is_primary = 0, updated_at = ?
           WHERE exercise_id = ? AND id != ?`,
          parsed.updatedAt,
          parsed.exerciseId,
          parsed.id,
        );
      }
      const result = await db.runAsync(
        `UPDATE exercise_photos SET
          caption = ?, sort_order = ?, is_primary = ?, updated_at = ?
         WHERE id = ?`,
        parsed.caption,
        parsed.sortOrder,
        toDbFlag(parsed.isPrimary),
        parsed.updatedAt,
        parsed.id,
      );
      if (result.changes === 0) {
        throw new Error('Фотография упражнения не найдена.');
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'Фотография упражнения не найдена.') {
      throw error;
    }
    rethrowConstraint(error, 'Не удалось обновить фотографию упражнения.');
  }
  return parsed;
}

export async function deleteExercisePhotoRow(
  db: SQLiteDatabase,
  id: string,
): Promise<ExercisePhoto | null> {
  const current = await getExercisePhoto(db, id);
  if (!current) {
    return null;
  }
  await db.runAsync('DELETE FROM exercise_photos WHERE id = ?', id);
  if (current.isPrimary) {
    const next = await db.getFirstAsync<PhotoRow>(
      `SELECT * FROM exercise_photos
       WHERE exercise_id = ?
       ORDER BY sort_order ASC, created_at ASC
       LIMIT 1`,
      current.exerciseId,
    );
    if (next) {
      await db.runAsync(
        'UPDATE exercise_photos SET is_primary = 1, updated_at = ? WHERE id = ?',
        new Date().toISOString(),
        next.id,
      );
    }
  }
  return current;
}

export async function reorderExercisePhotos(
  db: SQLiteDatabase,
  exerciseId: string,
  orderedIds: readonly string[],
  updatedAt: string,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (let index = 0; index < orderedIds.length; index += 1) {
      await db.runAsync(
        `UPDATE exercise_photos
         SET sort_order = ?, updated_at = ?
         WHERE id = ? AND exercise_id = ?`,
        index,
        updatedAt,
        orderedIds[index]!,
        exerciseId,
      );
    }
  });
}
