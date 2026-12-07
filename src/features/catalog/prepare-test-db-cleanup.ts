import type { SQLiteDatabase } from 'expo-sqlite';

import {
  deleteStoredPhotoFile,
} from '@/services/media/process-photo';
import { documentDirectory } from 'expo-file-system/legacy';
import { flushPendingPhotoDeletes } from '@/services/media/photo-service';
import { sanitizePhotoRelativePath } from '@/services/media/photo-paths';
import { STAGE3_STARTER_EXERCISES_FLAG } from '@/database/seeds/stage3-seed';
import { CATALOG_IMPORT_FLAG } from '@/features/catalog/import-portable-catalog';
import { nowIsoUtc } from '@/utils/datetime';

export type CleanupSelection = {
  trainingData: boolean;
  catalogData: boolean;
  bodyMeasurements: boolean;
};

export type CleanupResult = {
  deletedPhotoRows: number;
  pendingFileDeletes: number;
  categories: string[];
};

/**
 * Управляемая очистка тестовых данных.
 * Профиль, app_settings, schedule_change_reasons и миграции не трогаем.
 * Файлы фото удаляются после успешной транзакции SQLite.
 */
export async function cleanupSelectedData(
  db: SQLiteDatabase,
  selection: CleanupSelection,
): Promise<CleanupResult> {
  const open = await db.getFirstAsync<{ c: number }>(
    `SELECT COUNT(*) AS c FROM workout_sessions
     WHERE status IN ('IN_PROGRESS', 'PAUSED')`,
  );
  if ((open?.c ?? 0) > 0) {
    throw new Error(
      'Есть открытая тренировка. Завершите или отмените её перед очисткой.',
    );
  }

  const categories: string[] = [];
  let photoPaths: string[] = [];

  if (selection.catalogData) {
    const exercisePhotos = await db.getAllAsync<{ relative_path: string }>(
      'SELECT relative_path FROM exercise_photos',
    );
    const equipmentPhotos = await db.getAllAsync<{ relative_path: string }>(
      'SELECT relative_path FROM equipment_photos',
    );
    photoPaths = [...exercisePhotos, ...equipmentPhotos].map((row) => row.relative_path);
  }

  await db.withTransactionAsync(async () => {
    if (selection.trainingData) {
      await db.execAsync(`
DELETE FROM rest_timers;
DELETE FROM cardio_intervals;
DELETE FROM cardio_sessions;
DELETE FROM strength_sets;
DELETE FROM workout_items;
DELETE FROM workout_session_events;
DELETE FROM readiness_logs;
DELETE FROM workout_sessions;
DELETE FROM workout_schedule_event_reasons;
DELETE FROM workout_schedule_events;
DELETE FROM scheduled_workouts;
DELETE FROM planning_cycles;
DELETE FROM workout_template_items;
DELETE FROM workout_templates;
DELETE FROM program_versions;
DELETE FROM programs;
DELETE FROM app_data_flags
 WHERE flag_key LIKE 'active_workout_item.%';
`);
      categories.push('программы, циклы, календарь, сессии, подходы, кардио');
    }

    if (selection.catalogData) {
      await db.execAsync(`
DELETE FROM exercise_equipment;
DELETE FROM exercise_muscles;
DELETE FROM exercise_photos;
DELETE FROM equipment_photos;
DELETE FROM exercises;
DELETE FROM equipment;
DELETE FROM app_data_flags
 WHERE flag_key IN ('${CATALOG_IMPORT_FLAG}', '${STAGE3_STARTER_EXERCISES_FLAG}');
`);
      categories.push('упражнения и оборудование справочника');
    }

    if (selection.bodyMeasurements) {
      await db.execAsync('DELETE FROM body_measurements;');
      categories.push('дневник веса');
    }
  });

  const fkRows = await db.getAllAsync<{ table: string; rowid: number }>('PRAGMA foreign_key_check');
  if (fkRows.length > 0) {
    throw new Error(`Очистка нарушила внешние ключи (${fkRows.length}).`);
  }
  const integrity = await db.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
  if (!integrity || integrity.integrity_check !== 'ok') {
    throw new Error(`Очистка: integrity_check = ${integrity?.integrity_check ?? 'null'}.`);
  }

  let pendingFileDeletes = 0;
  const root = documentDirectory;
  if (root && photoPaths.length > 0) {
    for (const relativePath of photoPaths) {
      try {
        const safe = sanitizePhotoRelativePath(relativePath);
        await deleteStoredPhotoFile({ documentDirectory: root, relativePath: safe });
      } catch {
        await db.runAsync(
          `INSERT OR IGNORE INTO pending_photo_deletes (relative_path, created_at) VALUES (?, ?)`,
          relativePath,
          nowIsoUtc(),
        );
        pendingFileDeletes += 1;
      }
    }
  }

  await flushPendingPhotoDeletes(db);
  return {
    deletedPhotoRows: photoPaths.length,
    pendingFileDeletes,
    categories,
  };
}
