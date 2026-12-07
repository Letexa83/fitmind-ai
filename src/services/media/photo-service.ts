import { documentDirectory } from 'expo-file-system/legacy';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  deleteEquipmentPhotoRow,
  insertEquipmentPhoto,
  listEquipmentPhotos,
  reorderEquipmentPhotos,
  updateEquipmentPhoto,
} from '@/database/repositories/equipment-photos-repository';
import {
  deleteExercisePhotoRow,
  insertExercisePhoto,
  listExercisePhotos,
  reorderExercisePhotos,
  updateExercisePhoto,
} from '@/database/repositories/exercise-photos-repository';
import type { EquipmentPhoto, ExercisePhoto } from '@/domain/media/schemas';
import {
  deleteStoredPhotoFile,
  photoFileExists,
  processAndStorePhoto,
} from '@/services/media/process-photo';
import {
  equipmentPhotoRelativePath,
  exercisePhotoRelativePath,
  joinDocumentUri,
  sanitizePhotoRelativePath,
} from '@/services/media/photo-paths';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

function requireDocumentDirectory(): string {
  if (!documentDirectory) {
    throw new Error('Постоянный каталог приложения недоступен.');
  }
  return documentDirectory;
}

async function enqueuePendingDelete(db: SQLiteDatabase, relativePath: string): Promise<void> {
  const safe = sanitizePhotoRelativePath(relativePath);
  await db.runAsync(
    `INSERT OR IGNORE INTO pending_photo_deletes (relative_path, created_at) VALUES (?, ?)`,
    safe,
    nowIsoUtc(),
  );
}

export async function flushPendingPhotoDeletes(db: SQLiteDatabase): Promise<number> {
  const root = requireDocumentDirectory();
  const rows = await db.getAllAsync<{ relative_path: string }>(
    'SELECT relative_path FROM pending_photo_deletes',
  );
  let removed = 0;
  for (const row of rows) {
    try {
      await deleteStoredPhotoFile({ documentDirectory: root, relativePath: row.relative_path });
      await db.runAsync(
        'DELETE FROM pending_photo_deletes WHERE relative_path = ?',
        row.relative_path,
      );
      removed += 1;
    } catch {
      // Оставим в очереди до следующей попытки.
    }
  }
  return removed;
}

export function resolvePhotoUri(relativePath: string): string {
  return joinDocumentUri(requireDocumentDirectory(), relativePath);
}

export async function addExercisePhotoFromUri(
  db: SQLiteDatabase,
  input: {
    exerciseId: string;
    sourceUri: string;
    caption?: string | null;
    makePrimary?: boolean;
  },
): Promise<ExercisePhoto> {
  const root = requireDocumentDirectory();
  const photoId = createId();
  const relativePath = exercisePhotoRelativePath(input.exerciseId, photoId);
  const now = nowIsoUtc();
  const existing = await listExercisePhotos(db, input.exerciseId);
  const isPrimary = input.makePrimary === true || existing.length === 0;

  const stored = await processAndStorePhoto({
    sourceUri: input.sourceUri,
    documentDirectory: root,
    relativePath,
  });

  try {
    return await insertExercisePhoto(db, {
      id: photoId,
      exerciseId: input.exerciseId,
      relativePath: stored.relativePath,
      caption: input.caption?.trim() ? input.caption.trim() : null,
      sortOrder: existing.length,
      isPrimary,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    await deleteStoredPhotoFile({
      documentDirectory: root,
      relativePath: stored.relativePath,
    }).catch(() => undefined);
    throw error;
  }
}

export async function addEquipmentPhotoFromUri(
  db: SQLiteDatabase,
  input: {
    equipmentId: string;
    sourceUri: string;
    caption?: string | null;
    makePrimary?: boolean;
  },
): Promise<EquipmentPhoto> {
  const root = requireDocumentDirectory();
  const photoId = createId();
  const relativePath = equipmentPhotoRelativePath(input.equipmentId, photoId);
  const now = nowIsoUtc();
  const existing = await listEquipmentPhotos(db, input.equipmentId);
  const isPrimary = input.makePrimary === true || existing.length === 0;

  const stored = await processAndStorePhoto({
    sourceUri: input.sourceUri,
    documentDirectory: root,
    relativePath,
  });

  try {
    return await insertEquipmentPhoto(db, {
      id: photoId,
      equipmentId: input.equipmentId,
      relativePath: stored.relativePath,
      caption: input.caption?.trim() ? input.caption.trim() : null,
      sortOrder: existing.length,
      isPrimary,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    await deleteStoredPhotoFile({
      documentDirectory: root,
      relativePath: stored.relativePath,
    }).catch(() => undefined);
    throw error;
  }
}

export async function removeExercisePhoto(db: SQLiteDatabase, photoId: string): Promise<void> {
  const removed = await deleteExercisePhotoRow(db, photoId);
  if (!removed) {
    throw new Error('Фотография упражнения не найдена.');
  }
  const root = requireDocumentDirectory();
  try {
    await deleteStoredPhotoFile({
      documentDirectory: root,
      relativePath: removed.relativePath,
    });
  } catch {
    await enqueuePendingDelete(db, removed.relativePath);
  }
}

export async function removeEquipmentPhoto(db: SQLiteDatabase, photoId: string): Promise<void> {
  const removed = await deleteEquipmentPhotoRow(db, photoId);
  if (!removed) {
    throw new Error('Фотография тренажёра не найдена.');
  }
  const root = requireDocumentDirectory();
  try {
    await deleteStoredPhotoFile({
      documentDirectory: root,
      relativePath: removed.relativePath,
    });
  } catch {
    await enqueuePendingDelete(db, removed.relativePath);
  }
}

export async function setExercisePhotoPrimary(
  db: SQLiteDatabase,
  photoId: string,
): Promise<ExercisePhoto> {
  const row = await db.getFirstAsync<{ exercise_id: string }>(
    'SELECT exercise_id FROM exercise_photos WHERE id = ? LIMIT 1',
    photoId,
  );
  if (!row) {
    throw new Error('Фотография упражнения не найдена.');
  }
  const photos = await listExercisePhotos(db, row.exercise_id);
  const target = photos.find((photo) => photo.id === photoId);
  if (!target) {
    throw new Error('Фотография упражнения не найдена.');
  }
  return updateExercisePhoto(db, {
    ...target,
    isPrimary: true,
    updatedAt: nowIsoUtc(),
  });
}

export async function setEquipmentPhotoPrimary(
  db: SQLiteDatabase,
  photoId: string,
): Promise<EquipmentPhoto> {
  const row = await db.getFirstAsync<{ equipment_id: string }>(
    'SELECT equipment_id FROM equipment_photos WHERE id = ? LIMIT 1',
    photoId,
  );
  if (!row) {
    throw new Error('Фотография тренажёра не найдена.');
  }
  const photos = await listEquipmentPhotos(db, row.equipment_id);
  const target = photos.find((photo) => photo.id === photoId);
  if (!target) {
    throw new Error('Фотография тренажёра не найдена.');
  }
  return updateEquipmentPhoto(db, {
    ...target,
    isPrimary: true,
    updatedAt: nowIsoUtc(),
  });
}

export async function updateExercisePhotoCaption(
  db: SQLiteDatabase,
  photoId: string,
  caption: string | null,
): Promise<ExercisePhoto> {
  const photos = await db.getFirstAsync<{ exercise_id: string }>(
    'SELECT exercise_id FROM exercise_photos WHERE id = ? LIMIT 1',
    photoId,
  );
  if (!photos) {
    throw new Error('Фотография упражнения не найдена.');
  }
  const list = await listExercisePhotos(db, photos.exercise_id);
  const target = list.find((photo) => photo.id === photoId);
  if (!target) {
    throw new Error('Фотография упражнения не найдена.');
  }
  return updateExercisePhoto(db, {
    ...target,
    caption: caption?.trim() ? caption.trim() : null,
    updatedAt: nowIsoUtc(),
  });
}

export async function updateEquipmentPhotoCaption(
  db: SQLiteDatabase,
  photoId: string,
  caption: string | null,
): Promise<EquipmentPhoto> {
  const row = await db.getFirstAsync<{ equipment_id: string }>(
    'SELECT equipment_id FROM equipment_photos WHERE id = ? LIMIT 1',
    photoId,
  );
  if (!row) {
    throw new Error('Фотография тренажёра не найдена.');
  }
  const list = await listEquipmentPhotos(db, row.equipment_id);
  const target = list.find((photo) => photo.id === photoId);
  if (!target) {
    throw new Error('Фотография тренажёра не найдена.');
  }
  return updateEquipmentPhoto(db, {
    ...target,
    caption: caption?.trim() ? caption.trim() : null,
    updatedAt: nowIsoUtc(),
  });
}

export async function moveExercisePhoto(
  db: SQLiteDatabase,
  exerciseId: string,
  photoId: string,
  direction: 'up' | 'down',
): Promise<void> {
  const photos = await listExercisePhotos(db, exerciseId);
  const index = photos.findIndex((photo) => photo.id === photoId);
  if (index < 0) {
    throw new Error('Фотография упражнения не найдена.');
  }
  const swapWith = direction === 'up' ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= photos.length) {
    return;
  }
  const ordered = photos.map((photo) => photo.id);
  const temp = ordered[index]!;
  ordered[index] = ordered[swapWith]!;
  ordered[swapWith] = temp;
  await reorderExercisePhotos(db, exerciseId, ordered, nowIsoUtc());
}

export async function moveEquipmentPhoto(
  db: SQLiteDatabase,
  equipmentId: string,
  photoId: string,
  direction: 'up' | 'down',
): Promise<void> {
  const photos = await listEquipmentPhotos(db, equipmentId);
  const index = photos.findIndex((photo) => photo.id === photoId);
  if (index < 0) {
    throw new Error('Фотография тренажёра не найдена.');
  }
  const swapWith = direction === 'up' ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= photos.length) {
    return;
  }
  const ordered = photos.map((photo) => photo.id);
  const temp = ordered[index]!;
  ordered[index] = ordered[swapWith]!;
  ordered[swapWith] = temp;
  await reorderEquipmentPhotos(db, equipmentId, ordered, nowIsoUtc());
}

export async function checkPhotoAvailable(relativePath: string): Promise<boolean> {
  return photoFileExists({
    documentDirectory: requireDocumentDirectory(),
    relativePath,
  });
}
