import type { SQLiteDatabase } from 'expo-sqlite';

import { deleteAllBodyMeasurements } from '@/database/repositories/measurements-repository';
import { deleteAllUserProfiles } from '@/database/repositories/profile-repository';

/**
 * Область сброса профиля (этап 2).
 *
 * Удаляет сейчас:
 * - все строки `user_profile`;
 * - все строки `body_measurements` (журнал веса).
 *
 * Не удаляет:
 * - `app_settings` (тема, отдых и т.п.);
 * - справочник, программы и расписание этапа 3
 *   (`exercises`, `equipment`, `programs`, `scheduled_workouts` и связанные таблицы).
 *
 * Эти данные не привязаны к строке профиля. Отдельная команда «полный сброс»
 * ещё не согласована. Когда появятся фактические тренировки и фото,
 * их удаление нужно явно добавить сюда же и в текст подтверждения.
 */
export const PROFILE_RESET_SCOPE = [
  'user_profile',
  'body_measurements',
] as const;

export async function deleteProfileData(db: SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(async () => {
    await deleteAllUserProfiles(db);
    await deleteAllBodyMeasurements(db);
  });
}
