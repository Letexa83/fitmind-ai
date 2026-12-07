import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getAppDataFlag,
  setAppDataFlag,
} from '@/database/repositories/app-data-flags-repository';
import {
  getExerciseByCatalogKey,
  insertExercise,
} from '@/database/repositories/exercises-repository';
import {
  getScheduleChangeReasonByCode,
  insertScheduleChangeReason,
} from '@/database/repositories/schedule-reasons-repository';
import { exerciseSchema, type Exercise } from '@/domain/exercises/schemas';
import { STARTER_EXERCISES } from '@/domain/exercises/starter-catalog';
import { suggestedExerciseIconKey } from '@/domain/icons/exercise-icon-registry';
import { SYSTEM_SCHEDULE_REASONS } from '@/domain/schedule/constants';
import { scheduleChangeReasonSchema } from '@/domain/schedule/schemas';
import { CATALOG_IMPORT_FLAG } from '@/features/catalog/import-portable-catalog';
import { nowIsoUtc } from '@/utils/datetime';
import { createId } from '@/utils/id';

export const STAGE3_REASONS_FLAG = 'stage3.schedule_change_reasons.v1';
export const STAGE3_STARTER_EXERCISES_FLAG = 'stage3.starter_exercises.v1';

function buildStarterExercise(
  definition: (typeof STARTER_EXERCISES)[number],
  now: string,
): Exercise {
  return exerciseSchema.parse({
    id: createId(),
    catalogKey: definition.catalogKey,
    name: definition.name,
    category: definition.category,
    loadKind: definition.loadKind,
    techniqueDescription: null,
    techniqueNotes: null,
    recommendedRestSeconds: definition.recommendedRestSeconds,
    dumbbellWeightMode: definition.dumbbellWeightMode,
    iconKey: suggestedExerciseIconKey(definition.category, definition.loadKind),
    isFavorite: false,
    isArchived: false,
    isSystem: true,
    muscles: definition.muscles.map((muscle) => ({
      muscleGroup: muscle.muscleGroup,
      role: muscle.role,
    })),
    createdAt: now,
    updatedAt: now,
  });
}

async function seedSystemReasons(db: SQLiteDatabase, now: string): Promise<void> {
  const flag = await getAppDataFlag(db, STAGE3_REASONS_FLAG);
  if (flag === '1') {
    return;
  }

  for (const [index, reason] of SYSTEM_SCHEDULE_REASONS.entries()) {
    const existing = await getScheduleChangeReasonByCode(db, reason.code);
    if (existing) {
      continue;
    }

    await insertScheduleChangeReason(
      db,
      scheduleChangeReasonSchema.parse({
        id: createId(),
        code: reason.code,
        name: reason.name,
        category: reason.category,
        isSystem: true,
        isArchived: false,
        sortOrder: index,
        createdAt: now,
        updatedAt: now,
      }),
    );
  }

  await setAppDataFlag(db, STAGE3_REASONS_FLAG, '1', now);
}

/**
 * Досеивает отсутствующие starter-упражнения по catalog_key.
 * Не перезаписывает существующие карточки (в т.ч. пользовательские).
 * Повторный запуск безопасен; новые ключи (например treadmill) появляются при обновлении.
 */
async function seedStarterExercises(db: SQLiteDatabase, now: string): Promise<void> {
  // После импорта полного каталога 4.4.1 мини-сид не досеиваем — иначе вернутся старые 12 ключей.
  const catalogImported = await getAppDataFlag(db, CATALOG_IMPORT_FLAG);
  if (catalogImported) {
    await setAppDataFlag(db, STAGE3_STARTER_EXERCISES_FLAG, '1', now);
    return;
  }

  // После полного сброса справочника флаг ставится вручную, чтобы база осталась пустой
  // до явной загрузки каталога из меню.
  const starterDone = await getAppDataFlag(db, STAGE3_STARTER_EXERCISES_FLAG);
  if (starterDone === '1') {
    return;
  }

  for (const definition of STARTER_EXERCISES) {
    const existing = await getExerciseByCatalogKey(db, definition.catalogKey);
    if (existing) {
      continue;
    }
    await insertExercise(db, buildStarterExercise(definition, now));
  }

  await setAppDataFlag(db, STAGE3_STARTER_EXERCISES_FLAG, '1', now);
}

/** Системные причины и стартовые упражнения. Повторный запуск ничего не дублирует. */
export async function seedStage3ReferenceData(db: SQLiteDatabase): Promise<void> {
  const now = nowIsoUtc();
  await seedSystemReasons(db, now);
  await seedStarterExercises(db, now);
}
