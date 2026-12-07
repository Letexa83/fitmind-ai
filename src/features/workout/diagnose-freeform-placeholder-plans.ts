import type { SQLiteDatabase } from 'expo-sqlite';

import { planLoadParamsSchema } from '@/domain/programs/load-params';

export type FreeFormPlaceholderHit = {
  workoutItemId: string;
  workoutSessionId: string;
  sessionSource: string;
  sessionStatus: string;
  addSource: string;
  loadKind: string;
  placeholderDistanceMeters: number | null;
  placeholderDurationSeconds: number | null;
  itemStatus: string;
};

/**
 * Диагностика ошибочных плейсхолдер-целей в freeForm / ADDED.
 * Не изменяет данные. Массовый ремонт — только после подтверждения владельца.
 */
export async function diagnoseFreeFormPlaceholderPlans(
  db: SQLiteDatabase,
): Promise<FreeFormPlaceholderHit[]> {
  const rows = await db.getAllAsync<{
    item_id: string;
    session_id: string;
    session_source: string;
    session_status: string;
    add_source: string;
    load_kind: string;
    plan_params_json: string;
    item_status: string;
  }>(
    `SELECT wi.id AS item_id,
            wi.workout_session_id AS session_id,
            ws.source AS session_source,
            ws.status AS session_status,
            wi.add_source AS add_source,
            wi.load_kind AS load_kind,
            wi.plan_params_json AS plan_params_json,
            wi.status AS item_status
     FROM workout_items wi
     INNER JOIN workout_sessions ws ON ws.id = wi.workout_session_id
     WHERE ws.status != 'DISCARDED'
       AND wi.add_source IN ('ADDED', 'REPLACEMENT')
       AND wi.load_kind IN ('swimming', 'bike', 'treadmill')`,
  );

  const hits: FreeFormPlaceholderHit[] = [];
  for (const row of rows) {
    let parsed;
    try {
      parsed = planLoadParamsSchema.safeParse(JSON.parse(row.plan_params_json));
    } catch {
      continue;
    }
    if (!parsed.success || parsed.data.kind === 'strength') {
      continue;
    }
    const freeForm = parsed.data.freeForm === true || row.add_source === 'ADDED';
    if (!freeForm) {
      continue;
    }
    const distance =
      parsed.data.distanceMeters != null && parsed.data.distanceMeters > 0
        ? parsed.data.distanceMeters
        : null;
    const duration =
      parsed.data.durationSeconds != null && parsed.data.durationSeconds > 0
        ? parsed.data.durationSeconds
        : null;
    if (distance == null && duration == null) {
      continue;
    }
    hits.push({
      workoutItemId: row.item_id,
      workoutSessionId: row.session_id,
      sessionSource: row.session_source,
      sessionStatus: row.session_status,
      addSource: row.add_source,
      loadKind: row.load_kind,
      placeholderDistanceMeters: distance,
      placeholderDurationSeconds: duration,
      itemStatus: row.item_status,
    });
  }
  return hits;
}
