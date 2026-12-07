import type { SQLiteDatabase } from 'expo-sqlite';

import {
  deleteEquipment,
  listExerciseLinksForEquipment,
} from '@/database/repositories/equipment-repository';
import { listEquipmentPhotos } from '@/database/repositories/equipment-photos-repository';
import { deleteExercise } from '@/database/repositories/exercises-repository';
import { listExercisePhotos } from '@/database/repositories/exercise-photos-repository';
import { flushPendingPhotoDeletes } from '@/services/media/photo-service';
import { nowIsoUtc } from '@/utils/datetime';

export type CatalogEntityDeletionAssessment = {
  canDelete: boolean;
  reasons: string[];
  templateItemCount: number;
  workoutItemCount: number;
  strengthSetCount: number;
  exerciseLinkCount: number;
};

async function countRows(
  db: SQLiteDatabase,
  sql: string,
  id: string,
): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>(sql, id);
  return row?.count ?? 0;
}

export async function assessExerciseDeletion(
  db: SQLiteDatabase,
  exerciseId: string,
): Promise<CatalogEntityDeletionAssessment> {
  const templateItemCount = await countRows(
    db,
    'SELECT COUNT(*) AS count FROM workout_template_items WHERE exercise_id = ?',
    exerciseId,
  );
  const workoutItemCount = await countRows(
    db,
    'SELECT COUNT(*) AS count FROM workout_items WHERE exercise_id = ?',
    exerciseId,
  );
  const reasons: string[] = [];
  if (templateItemCount > 0) {
    reasons.push(`Используется в программе (${templateItemCount}).`);
  }
  if (workoutItemCount > 0) {
    reasons.push(`Есть в фактических тренировках (${workoutItemCount}).`);
  }
  return {
    canDelete: reasons.length === 0,
    reasons,
    templateItemCount,
    workoutItemCount,
    strengthSetCount: 0,
    exerciseLinkCount: 0,
  };
}

export async function assessEquipmentDeletion(
  db: SQLiteDatabase,
  equipmentId: string,
): Promise<CatalogEntityDeletionAssessment> {
  const templateItemCount = await countRows(
    db,
    'SELECT COUNT(*) AS count FROM workout_template_items WHERE equipment_id = ?',
    equipmentId,
  );
  const workoutItemCount = await countRows(
    db,
    'SELECT COUNT(*) AS count FROM workout_items WHERE equipment_id = ?',
    equipmentId,
  );
  const strengthSetCount = await countRows(
    db,
    'SELECT COUNT(*) AS count FROM strength_sets WHERE equipment_id = ?',
    equipmentId,
  );
  const links = await listExerciseLinksForEquipment(db, equipmentId);
  const reasons: string[] = [];
  if (templateItemCount > 0) {
    reasons.push(`Выбран в программе (${templateItemCount}).`);
  }
  if (workoutItemCount > 0) {
    reasons.push(`Есть в фактических тренировках (${workoutItemCount}).`);
  }
  if (strengthSetCount > 0) {
    reasons.push(`Указан в подходах (${strengthSetCount}).`);
  }
  return {
    canDelete: reasons.length === 0,
    reasons,
    templateItemCount,
    workoutItemCount,
    strengthSetCount,
    exerciseLinkCount: links.length,
  };
}

async function enqueuePhotoDeletes(
  db: SQLiteDatabase,
  relativePaths: string[],
): Promise<void> {
  const now = nowIsoUtc();
  for (const relativePath of relativePaths) {
    await db.runAsync(
      `INSERT OR IGNORE INTO pending_photo_deletes (relative_path, created_at) VALUES (?, ?)`,
      relativePath,
      now,
    );
  }
}

/**
 * Удаляет упражнение, если оно не в программах и не в факте.
 * Связи с тренажёрами и фото-строки снимаются каскадом; файлы — через очередь.
 */
export async function deleteUnusedExercise(
  db: SQLiteDatabase,
  exerciseId: string,
): Promise<void> {
  const assessment = await assessExerciseDeletion(db, exerciseId);
  if (!assessment.canDelete) {
    throw new Error(
      `Упражнение нельзя удалить: ${assessment.reasons.join(' ')} Можно архивировать.`,
    );
  }
  const photos = await listExercisePhotos(db, exerciseId);
  await deleteExercise(db, exerciseId);
  await enqueuePhotoDeletes(
    db,
    photos.map((photo) => photo.relativePath),
  );
  await flushPendingPhotoDeletes(db);
}

/**
 * Удаляет тренажёр, если он не выбран в программах/факте/подходах.
 * Связи exercise_equipment и фото-строки — CASCADE; файлы через очередь.
 */
export async function deleteUnusedEquipment(
  db: SQLiteDatabase,
  equipmentId: string,
): Promise<void> {
  const assessment = await assessEquipmentDeletion(db, equipmentId);
  if (!assessment.canDelete) {
    throw new Error(
      `Тренажёр нельзя удалить: ${assessment.reasons.join(' ')} Можно архивировать.`,
    );
  }
  const photos = await listEquipmentPhotos(db, equipmentId);
  await deleteEquipment(db, equipmentId);
  await enqueuePhotoDeletes(
    db,
    photos.map((photo) => photo.relativePath),
  );
  await flushPendingPhotoDeletes(db);
}

export type BulkDeleteBlockedItem = {
  id: string;
  name: string;
  reasons: string[];
};

export type BulkDeleteResult = {
  deleted: number;
  blocked: BulkDeleteBlockedItem[];
};

/** Удаляет только незанятые; занятые возвращает в blocked без частичного отката уже удалённых. */
export async function deleteUnusedExercisesBulk(
  db: SQLiteDatabase,
  items: readonly { id: string; name: string }[],
): Promise<BulkDeleteResult> {
  const blocked: BulkDeleteBlockedItem[] = [];
  let deleted = 0;
  for (const item of items) {
    const assessment = await assessExerciseDeletion(db, item.id);
    if (!assessment.canDelete) {
      blocked.push({ id: item.id, name: item.name, reasons: assessment.reasons });
      continue;
    }
    await deleteUnusedExercise(db, item.id);
    deleted += 1;
  }
  return { deleted, blocked };
}

export async function deleteUnusedEquipmentBulk(
  db: SQLiteDatabase,
  items: readonly { id: string; name: string }[],
): Promise<BulkDeleteResult> {
  const blocked: BulkDeleteBlockedItem[] = [];
  let deleted = 0;
  for (const item of items) {
    const assessment = await assessEquipmentDeletion(db, item.id);
    if (!assessment.canDelete) {
      blocked.push({ id: item.id, name: item.name, reasons: assessment.reasons });
      continue;
    }
    await deleteUnusedEquipment(db, item.id);
    deleted += 1;
  }
  return { deleted, blocked };
}
