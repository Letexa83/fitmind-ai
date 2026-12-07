import type { SQLiteDatabase } from 'expo-sqlite';

import { setAppDataFlag } from '@/database/repositories/app-data-flags-repository';
import { deleteAllUserProfiles } from '@/database/repositories/profile-repository';
import { STAGE3_STARTER_EXERCISES_FLAG } from '@/database/seeds/stage3-seed';
import { cleanupSelectedData } from '@/features/catalog/prepare-test-db-cleanup';
import { nowIsoUtc } from '@/utils/datetime';

/**
 * Сброс профиля = «новый пользователь» с пустым справочником.
 *
 * Удаляет:
 * - `user_profile`;
 * - `body_measurements`;
 * - программы, циклы, календарь, факт тренировок;
 * - справочник упражнений/оборудования (включая пользовательские карточки и фото).
 *
 * Каталог после сброса не импортируется — его загружают отдельно:
 * «Настройки → Загрузить каталог».
 *
 * Не удаляет:
 * - `app_settings` (тема, отдых и т.п.);
 * - справочник причин изменений расписания.
 */
export const PROFILE_RESET_SCOPE = [
  'user_profile',
  'body_measurements',
  'programs',
  'planning_cycles',
  'scheduled_workouts',
  'workout_sessions',
  'exercises',
  'equipment',
] as const;

export async function deleteProfileData(db: SQLiteDatabase): Promise<void> {
  await cleanupSelectedData(db, {
    trainingData: true,
    catalogData: true,
    bodyMeasurements: true,
  });
  await deleteAllUserProfiles(db);

  // Очистка снимает флаги сида/импорта. Ставим флаг стартовых 12 упражнений,
  // чтобы при следующем запуске migrate не заполнил пустой справочник мини-сидом.
  // Полный каталог пользователь загружает вручную из меню.
  await setAppDataFlag(db, STAGE3_STARTER_EXERCISES_FLAG, '1', nowIsoUtc());

  const fkRows = await db.getAllAsync<{ table: string; rowid: number }>('PRAGMA foreign_key_check');
  if (fkRows.length > 0) {
    throw new Error(`Сброс профиля нарушил внешние ключи (${fkRows.length}).`);
  }
}
