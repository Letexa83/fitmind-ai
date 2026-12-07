/**
 * @jest-environment node
 *
 * Проверка rebuild CHECK для treadmill на реальном SQLite.
 */
// @ts-nocheck
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type SqliteDb = {
  exec: (sql: string) => void;
  prepare: (sql: string) => {
    run: (...params: unknown[]) => unknown;
    get: (...params: unknown[]) => unknown;
    all: (...params: unknown[]) => unknown[];
  };
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => SqliteDb;
};

function extractMigrationSql(): string {
  const source = readFileSync(
    join(__dirname, '../src/database/migrations/011_treadmill_load_kind.ts'),
    'utf8',
  );
  const match = source.match(/await db\.execAsync\(`([\s\S]*?)`\);/);
  if (!match) {
    throw new Error('Не найден SQL миграции 011');
  }
  return match[1]!;
}

describe('миграция 011 treadmill', () => {
  test('расширяет CHECK и сохраняет данные', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE exercises (
        id TEXT PRIMARY KEY NOT NULL,
        catalog_key TEXT,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        load_kind TEXT NOT NULL,
        technique_description TEXT,
        technique_notes TEXT,
        recommended_rest_seconds INTEGER,
        dumbbell_weight_mode TEXT,
        is_favorite INTEGER NOT NULL DEFAULT 0,
        is_archived INTEGER NOT NULL DEFAULT 0,
        is_system INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK (category IN (
          'machines', 'dumbbells', 'barbell', 'bodyweight', 'cables',
          'swimming', 'bike', 'other_cardio'
        )),
        CHECK (load_kind IN ('strength', 'swimming', 'bike'))
      );
      CREATE TABLE programs (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL
      );
      CREATE TABLE program_versions (
        id TEXT PRIMARY KEY NOT NULL,
        program_id TEXT NOT NULL,
        FOREIGN KEY (program_id) REFERENCES programs (id)
      );
      CREATE TABLE workout_templates (
        id TEXT PRIMARY KEY NOT NULL,
        program_version_id TEXT NOT NULL,
        FOREIGN KEY (program_version_id) REFERENCES program_versions (id)
      );
      CREATE TABLE equipment (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL
      );
      CREATE TABLE workout_template_items (
        id TEXT PRIMARY KEY NOT NULL,
        template_id TEXT NOT NULL,
        program_version_id TEXT NOT NULL,
        logical_item_id TEXT NOT NULL,
        exercise_id TEXT NOT NULL,
        equipment_id TEXT,
        sort_order INTEGER NOT NULL,
        load_kind TEXT NOT NULL,
        params_json TEXT NOT NULL,
        exercise_name_snapshot TEXT NOT NULL,
        exercise_category_snapshot TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (program_version_id, logical_item_id),
        FOREIGN KEY (template_id) REFERENCES workout_templates (id),
        FOREIGN KEY (program_version_id) REFERENCES program_versions (id),
        FOREIGN KEY (exercise_id) REFERENCES exercises (id),
        FOREIGN KEY (equipment_id) REFERENCES equipment (id),
        CHECK (load_kind IN ('strength', 'swimming', 'bike')),
        CHECK (exercise_category_snapshot IN (
          'machines', 'dumbbells', 'barbell', 'bodyweight', 'cables',
          'swimming', 'bike', 'other_cardio'
        ))
      );
      CREATE TABLE workout_sessions (
        id TEXT PRIMARY KEY NOT NULL
      );
      CREATE TABLE workout_items (
        id TEXT PRIMARY KEY NOT NULL,
        workout_session_id TEXT NOT NULL,
        exercise_id TEXT NOT NULL,
        equipment_id TEXT,
        source_template_item_id TEXT,
        logical_item_id TEXT NOT NULL,
        exercise_name_snapshot TEXT NOT NULL,
        load_kind TEXT NOT NULL,
        muscle_groups_json TEXT,
        equipment_snapshot_json TEXT,
        plan_params_json TEXT NOT NULL,
        actual_params_json TEXT,
        plan_sort_order INTEGER NOT NULL,
        actual_sort_order INTEGER NOT NULL,
        status TEXT NOT NULL,
        add_source TEXT NOT NULL,
        skip_or_replace_reason TEXT,
        comment TEXT,
        replaces_item_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (workout_session_id) REFERENCES workout_sessions (id),
        FOREIGN KEY (exercise_id) REFERENCES exercises (id),
        CHECK (load_kind IN ('strength', 'swimming', 'bike')),
        CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'PARTIAL', 'SKIPPED', 'REPLACED')),
        CHECK (add_source IN ('FROM_PLAN', 'ADDED', 'REPLACEMENT'))
      );
      CREATE TABLE cardio_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        workout_item_id TEXT NOT NULL UNIQUE,
        load_kind TEXT NOT NULL,
        plan_params_json TEXT,
        actual_params_json TEXT NOT NULL,
        totals_source TEXT NOT NULL DEFAULT 'AGGREGATE',
        status TEXT NOT NULL,
        performed_at TEXT,
        comment TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (workout_item_id) REFERENCES workout_items (id),
        CHECK (load_kind IN ('swimming', 'bike')),
        CHECK (totals_source IN ('AGGREGATE', 'SEGMENTS')),
        CHECK (status IN ('PLANNED', 'CONFIRMED', 'CANCELLED'))
      );
      CREATE TABLE cardio_intervals (
        id TEXT PRIMARY KEY NOT NULL,
        cardio_session_id TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (cardio_session_id) REFERENCES cardio_sessions (id)
      );
    `);

    db.prepare(
      `INSERT INTO exercises (
        id, catalog_key, name, category, load_kind, technique_description, technique_notes,
        recommended_rest_seconds, dumbbell_weight_mode, is_favorite, is_archived, is_system,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, 0, 0, 1, ?, ?)`,
    ).run(
      'ex-1',
      'breaststroke',
      'Плавание брассом',
      'swimming',
      'swimming',
      '2026-01-01T00:00:00.000Z',
      '2026-01-01T00:00:00.000Z',
    );

    db.prepare(`INSERT INTO workout_sessions (id) VALUES (?)`).run('sess-1');
    db.prepare(
      `INSERT INTO workout_items (
        id, workout_session_id, exercise_id, equipment_id, source_template_item_id, logical_item_id,
        exercise_name_snapshot, load_kind, muscle_groups_json, equipment_snapshot_json,
        plan_params_json, actual_params_json, plan_sort_order, actual_sort_order, status, add_source,
        skip_or_replace_reason, comment, replaces_item_id, created_at, updated_at
      ) VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, NULL, NULL, ?, NULL, 0, 0, 'NOT_STARTED', 'FROM_PLAN',
        NULL, NULL, NULL, ?, ?)`,
    ).run(
      'item-1',
      'sess-1',
      'ex-1',
      'logical-1',
      'Плавание брассом',
      'swimming',
      '{}',
      '2026-01-01T00:00:00.000Z',
      '2026-01-01T00:00:00.000Z',
    );

    db.exec(extractMigrationSql());

    const integrity = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
    expect(integrity.integrity_check).toBe('ok');
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);

    const kept = db
      .prepare('SELECT id, load_kind FROM workout_items WHERE id = ?')
      .get('item-1') as { id: string; load_kind: string };
    expect(kept).toEqual({ id: 'item-1', load_kind: 'swimming' });

    db.prepare(
      `INSERT INTO exercises (
        id, catalog_key, name, category, load_kind, technique_description, technique_notes,
        recommended_rest_seconds, dumbbell_weight_mode, is_favorite, is_archived, is_system,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, 0, 0, 1, ?, ?)`,
    ).run(
      'ex-tread',
      'treadmill',
      'Беговая дорожка',
      'treadmill',
      'treadmill',
      '2026-01-01T00:00:00.000Z',
      '2026-01-01T00:00:00.000Z',
    );

    db.prepare(
      `INSERT INTO workout_items (
        id, workout_session_id, exercise_id, equipment_id, source_template_item_id, logical_item_id,
        exercise_name_snapshot, load_kind, muscle_groups_json, equipment_snapshot_json,
        plan_params_json, actual_params_json, plan_sort_order, actual_sort_order, status, add_source,
        skip_or_replace_reason, comment, replaces_item_id, created_at, updated_at
      ) VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, NULL, NULL, ?, NULL, 1, 1, 'NOT_STARTED', 'ADDED',
        NULL, NULL, NULL, ?, ?)`,
    ).run(
      'item-2',
      'sess-1',
      'ex-tread',
      'logical-2',
      'Беговая дорожка',
      'treadmill',
      '{}',
      '2026-01-01T00:00:00.000Z',
      '2026-01-01T00:00:00.000Z',
    );

    db.prepare(
      `INSERT INTO cardio_sessions (
        id, workout_item_id, load_kind, plan_params_json, actual_params_json,
        totals_source, status, performed_at, comment, created_at, updated_at
      ) VALUES (?, ?, ?, NULL, ?, 'AGGREGATE', 'PLANNED', NULL, NULL, ?, ?)`,
    ).run(
      'cardio-1',
      'item-2',
      'treadmill',
      '{}',
      '2026-01-01T00:00:00.000Z',
      '2026-01-01T00:00:00.000Z',
    );

    const cardio = db.prepare('SELECT load_kind FROM cardio_sessions WHERE id = ?').get('cardio-1') as {
      load_kind: string;
    };
    expect(cardio.load_kind).toBe('treadmill');
  });
});
