import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Миграция 5: сущность тренировочного цикла (planning_cycles) и
 * planning_cycle_id у scheduled_workouts.
 *
 * Существующие слоты получают один legacy-цикл на программу.
 * Ключи occurrence пересобираются с cycleId.
 * Массовая перестройка календаря не выполняется.
 */
export async function applyMigration005(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
PRAGMA foreign_keys = OFF;

CREATE TABLE planning_cycles (
  id TEXT PRIMARY KEY NOT NULL,
  program_id TEXT NOT NULL,
  source_program_version_id TEXT NOT NULL,
  cycle_number INTEGER NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT,
  duration_days INTEGER,
  schedule_mode TEXT NOT NULL,
  schedule_snapshot_json TEXT NOT NULL,
  target_workouts_per_week INTEGER NOT NULL,
  status TEXT NOT NULL,
  is_legacy INTEGER NOT NULL DEFAULT 0,
  published_at TEXT,
  comment TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (program_id) REFERENCES programs (id) ON DELETE RESTRICT,
  FOREIGN KEY (source_program_version_id) REFERENCES program_versions (id) ON DELETE RESTRICT,
  CHECK (cycle_number >= 1),
  CHECK (length(start_date) = 10),
  CHECK (end_date IS NULL OR length(end_date) = 10),
  CHECK (duration_days IS NULL OR duration_days >= 1),
  CHECK (schedule_mode IN ('fixed_weekly', 'floating')),
  CHECK (target_workouts_per_week BETWEEN 1 AND 14),
  CHECK (status IN (
    'PLANNED', 'CURRENT', 'COMPLETED_PERIOD', 'TERMINATED_EARLY', 'ADMIN_CANCELLED'
  )),
  CHECK (is_legacy IN (0, 1))
);

CREATE UNIQUE INDEX idx_planning_cycles_program_number
  ON planning_cycles (program_id, cycle_number);
CREATE INDEX idx_planning_cycles_program_status
  ON planning_cycles (program_id, status);
CREATE INDEX idx_planning_cycles_dates
  ON planning_cycles (start_date, end_date);

CREATE TABLE scheduled_workouts_v5 (
  id TEXT PRIMARY KEY NOT NULL,
  program_id TEXT NOT NULL,
  planning_cycle_id TEXT NOT NULL,
  program_version_id TEXT NOT NULL,
  template_id TEXT NOT NULL,
  logical_template_id TEXT NOT NULL,
  local_date TEXT NOT NULL,
  original_local_date TEXT NOT NULL,
  status TEXT NOT NULL,
  is_rescheduled INTEGER NOT NULL DEFAULT 0,
  origin TEXT NOT NULL,
  sequence_index INTEGER,
  schedule_occurrence_key TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'local',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (program_id) REFERENCES programs (id) ON DELETE RESTRICT,
  FOREIGN KEY (planning_cycle_id) REFERENCES planning_cycles (id) ON DELETE RESTRICT,
  FOREIGN KEY (program_version_id) REFERENCES program_versions (id) ON DELETE RESTRICT,
  FOREIGN KEY (template_id) REFERENCES workout_templates (id) ON DELETE RESTRICT,
  CHECK (length(local_date) = 10),
  CHECK (length(original_local_date) = 10),
  CHECK (status IN (
    'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'MISSED', 'EXCLUDED_FROM_PLAN'
  )),
  CHECK (is_rescheduled IN (0, 1)),
  CHECK (origin IN ('generated', 'manual')),
  CHECK (sequence_index IS NULL OR sequence_index >= 0),
  CHECK (length(timezone) BETWEEN 1 AND 64)
);
`);

  // Программы, у которых уже есть слоты или опубликованная версия.
  const programRows = await db.getAllAsync<{
    id: string;
    start_date: string | null;
    duration_days: number | null;
    cycle_length_weeks: number | null;
    schedule_mode: string;
    target_workouts_per_week: number;
    created_at: string;
    updated_at: string;
  }>(`
SELECT DISTINCT p.id, p.start_date, p.duration_days, p.cycle_length_weeks,
       p.schedule_mode, p.target_workouts_per_week, p.created_at, p.updated_at
FROM programs p
WHERE EXISTS (SELECT 1 FROM scheduled_workouts sw WHERE sw.program_id = p.id)
   OR EXISTS (
     SELECT 1 FROM program_versions pv
     WHERE pv.program_id = p.id AND pv.status = 'published'
   )
`);

  for (const program of programRows) {
    const version = await db.getFirstAsync<{ id: string; published_at: string | null }>(
      `SELECT id, published_at FROM program_versions
       WHERE program_id = ? AND status = 'published'
       ORDER BY version_number DESC LIMIT 1`,
      program.id,
    );
    if (!version) {
      continue;
    }

    const dateBounds = await db.getFirstAsync<{
      min_original: string | null;
      max_original: string | null;
      max_local: string | null;
    }>(
      `SELECT MIN(original_local_date) AS min_original,
              MAX(original_local_date) AS max_original,
              MAX(local_date) AS max_local
       FROM scheduled_workouts WHERE program_id = ?`,
      program.id,
    );

    const startDate =
      program.start_date ??
      dateBounds?.min_original ??
      (version.published_at ? version.published_at.slice(0, 10) : program.created_at.slice(0, 10));

    let durationDays = program.duration_days;
    if (durationDays === null && program.cycle_length_weeks !== null) {
      durationDays = program.cycle_length_weeks * 7;
    }

    let endDate: string | null = null;
    if (durationDays !== null && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      const [y, m, d] = startDate.split('-').map(Number);
      const date = new Date(y, m - 1, d);
      date.setDate(date.getDate() + durationDays - 1);
      const yy = date.getFullYear();
      const mm = String(date.getMonth() + 1).padStart(2, '0');
      const dd = String(date.getDate()).padStart(2, '0');
      endDate = `${yy}-${mm}-${dd}`;
    } else if (dateBounds?.max_original) {
      endDate = dateBounds.max_original;
    }

    const templates = await db.getAllAsync<{
      logical_template_id: string;
      name: string;
      weekdays_json: string;
    }>(
      `SELECT logical_template_id, name, weekdays_json
       FROM workout_templates WHERE program_version_id = ?
       ORDER BY sort_order ASC`,
      version.id,
    );

    const snapshot = {
      templates: templates.map((template) => ({
        logicalTemplateId: template.logical_template_id,
        name: template.name,
        weekdays: JSON.parse(template.weekdays_json) as number[],
      })),
    };

    const cycleId = legacyCycleId(program.id);
    const now = program.updated_at;
    await db.runAsync(
      `INSERT INTO planning_cycles (
        id, program_id, source_program_version_id, cycle_number,
        start_date, end_date, duration_days, schedule_mode, schedule_snapshot_json,
        target_workouts_per_week, status, is_legacy, published_at, comment,
        created_at, updated_at
      ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, 'CURRENT', 1, ?, ?, ?, ?)`,
      cycleId,
      program.id,
      version.id,
      startDate,
      endDate,
      durationDays,
      program.schedule_mode,
      JSON.stringify(snapshot),
      program.target_workouts_per_week,
      version.published_at,
      'Legacy-цикл миграции 5: границы восстановлены приблизительно; исходные слоты и история сохранены.',
      now,
      now,
    );

    await db.runAsync(
      `INSERT INTO scheduled_workouts_v5 (
        id, program_id, planning_cycle_id, program_version_id, template_id, logical_template_id,
        local_date, original_local_date, status, is_rescheduled, origin, sequence_index,
        schedule_occurrence_key, timezone, created_at, updated_at
      )
      SELECT
        id, program_id, ?, program_version_id, template_id, logical_template_id,
        local_date, original_local_date, status, is_rescheduled, origin, sequence_index,
        CASE
          WHEN origin = 'manual' THEN schedule_occurrence_key
          ELSE 'fixed:' || program_id || ':' || ? || ':' || logical_template_id || ':' || original_local_date
        END,
        timezone, created_at, updated_at
      FROM scheduled_workouts
      WHERE program_id = ?`,
      cycleId,
      cycleId,
      program.id,
    );
  }

  // На случай программ без опубликованной версии, но со слотами (не должно быть) —
  // слоты без цикла не переносим: они блокируют FK. Проверим остаток.
  const orphanCount = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM scheduled_workouts sw
     WHERE NOT EXISTS (
       SELECT 1 FROM scheduled_workouts_v5 v5 WHERE v5.id = sw.id
     )`,
  );
  if ((orphanCount?.count ?? 0) > 0) {
    throw new Error(
      `Миграция 5: остались слоты без цикла (${orphanCount?.count}). Обновление прервано.`,
    );
  }

  await db.execAsync(`
DROP TABLE scheduled_workouts;
ALTER TABLE scheduled_workouts_v5 RENAME TO scheduled_workouts;

CREATE INDEX IF NOT EXISTS idx_scheduled_local_date
  ON scheduled_workouts (local_date);
CREATE INDEX IF NOT EXISTS idx_scheduled_program_date
  ON scheduled_workouts (program_id, local_date);
CREATE INDEX IF NOT EXISTS idx_scheduled_status
  ON scheduled_workouts (status);
CREATE INDEX IF NOT EXISTS idx_scheduled_version
  ON scheduled_workouts (program_version_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_cycle
  ON scheduled_workouts (planning_cycle_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_scheduled_workouts_occurrence_key
  ON scheduled_workouts (schedule_occurrence_key);

PRAGMA foreign_keys = ON;
`);

  // Проверка ссылочной целостности.
  const brokenCycle = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM scheduled_workouts sw
     WHERE NOT EXISTS (
       SELECT 1 FROM planning_cycles pc WHERE pc.id = sw.planning_cycle_id
     )`,
  );
  if ((brokenCycle?.count ?? 0) > 0) {
    throw new Error('Миграция 5: нарушена ссылочная целостность planning_cycle_id.');
  }
}

/** Детерминированный UUID-подобный id legacy-цикла на программу (не случайный). */
function legacyCycleId(programId: string): string {
  const hex = programId.replace(/-/g, '').toLowerCase().padEnd(32, '0').slice(0, 32);
  // Версия/вариант фиксируем как UUID v4-подобную форму для совместимости с Zod uuid.
  const chars = hex.split('');
  chars[12] = '4';
  const variantCode = Number.parseInt(chars[16] ?? '8', 16);
  chars[16] = ((variantCode & 0x3) | 0x8).toString(16);
  const value = chars.join('');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}
