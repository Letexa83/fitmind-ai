import type { SQLiteDatabase } from 'expo-sqlite';

import { listEquipment } from '@/database/repositories/equipment-repository';
import { listExercises } from '@/database/repositories/exercises-repository';
import {
  mapExercisePhotoThumbs,
  type EntityPhotoThumbInfo,
} from '@/database/repositories/photo-thumbs-repository';
import type { Equipment } from '@/domain/equipment/schemas';
import {
  buildExerciseSearchHaystack,
  type ExercisePickerRow,
} from '@/features/exercises/exercise-filter';
import { EXERCISE_CATEGORY_LABEL } from '@/domain/exercises/constants';

export type ExercisePickerDataset = {
  rows: ExercisePickerRow[];
  equipmentCatalog: Equipment[];
  thumbById: Record<string, EntityPhotoThumbInfo>;
};

type LinkRow = { exercise_id: string; equipment_id: string };
type UsageRow = { exercise_id: string; usage_count: number; last_used_at: string | null };

async function loadEquipmentLinksByExercise(
  db: SQLiteDatabase,
): Promise<Map<string, string[]>> {
  const rows = await db.getAllAsync<LinkRow>(
    'SELECT exercise_id, equipment_id FROM exercise_equipment',
  );
  const map = new Map<string, string[]>();
  for (const row of rows) {
    const list = map.get(row.exercise_id) ?? [];
    list.push(row.equipment_id);
    map.set(row.exercise_id, list);
  }
  return map;
}

/**
 * Фактическая статистика использования из журнала (не DISCARDED).
 * Без фиктивной истории: нули, если сессий не было.
 */
async function loadExerciseUsageStats(
  db: SQLiteDatabase,
): Promise<Map<string, { count: number; lastUsedAt: string | null }>> {
  const rows = await db.getAllAsync<UsageRow>(
    `SELECT wi.exercise_id AS exercise_id,
            COUNT(*) AS usage_count,
            MAX(COALESCE(ws.ended_at, ws.started_at, wi.created_at)) AS last_used_at
     FROM workout_items wi
     INNER JOIN workout_sessions ws ON ws.id = wi.workout_session_id
     WHERE ws.status != 'DISCARDED'
     GROUP BY wi.exercise_id`,
  );
  const map = new Map<string, { count: number; lastUsedAt: string | null }>();
  for (const row of rows) {
    map.set(row.exercise_id, {
      count: row.usage_count,
      lastUsedAt: row.last_used_at,
    });
  }
  return map;
}

export async function loadExercisePickerDataset(
  db: SQLiteDatabase,
): Promise<ExercisePickerDataset> {
  const [exercises, equipmentCatalog, links, usage] = await Promise.all([
    listExercises(db, { includeArchived: true }),
    listEquipment(db, { includeArchived: false }),
    loadEquipmentLinksByExercise(db),
    loadExerciseUsageStats(db),
  ]);

  const equipmentNameById = new Map(
    equipmentCatalog.map((item) => [item.id, item.name] as const),
  );

  const rows: ExercisePickerRow[] = exercises.map((exercise) => {
    const equipmentIds = links.get(exercise.id) ?? [];
    const equipmentNames = equipmentIds
      .map((id) => equipmentNameById.get(id))
      .filter((name): name is string => Boolean(name));
    const stats = usage.get(exercise.id);
    const primaryEquipmentLabel =
      equipmentNames[0] ?? EXERCISE_CATEGORY_LABEL[exercise.category] ?? null;
    return {
      exercise,
      equipmentIds,
      equipmentNames,
      primaryEquipmentLabel,
      usageCount: stats?.count ?? 0,
      lastUsedAt: stats?.lastUsedAt ?? null,
      hasPhoto: false,
      searchHaystack: buildExerciseSearchHaystack({ exercise, equipmentNames }),
    };
  });

  const thumbById = await mapExercisePhotoThumbs(
    db,
    rows.map((row) => row.exercise.id),
  );
  for (const row of rows) {
    const thumb = thumbById[row.exercise.id];
    row.hasPhoto = (thumb?.photoCount ?? 0) > 0;
  }

  return { rows, equipmentCatalog, thumbById };
}
