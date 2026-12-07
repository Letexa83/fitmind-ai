/**
 * @jest-environment node
 *
 * Проверка миграции 012: icon_key + таблицы фото.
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
    join(__dirname, '../src/database/migrations/012_photos_and_icon_key.ts'),
    'utf8',
  );
  const match = source.match(/await db\.execAsync\(`([\s\S]*?)`\);/);
  if (!match) {
    throw new Error('Не найден SQL миграции 012');
  }
  return match[1]!;
}

describe('миграция 012 photos + icon_key', () => {
  test('добавляет icon_key, таблицы фото и сохраняет упражнения', () => {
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
        updated_at TEXT NOT NULL
      );
      CREATE TABLE equipment (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        available_weights_json TEXT NOT NULL DEFAULT '[]',
        is_archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO exercises (
        id, catalog_key, name, category, load_kind, technique_description, technique_notes,
        recommended_rest_seconds, dumbbell_weight_mode, is_favorite, is_archived, is_system,
        created_at, updated_at
      ) VALUES (
        'e1', 'dumbbell_bench_press', 'Жим', 'dumbbells', 'strength', NULL, NULL,
        90, 'per_dumbbell', 0, 0, 1, 't0', 't0'
      );
      INSERT INTO exercises (
        id, catalog_key, name, category, load_kind, technique_description, technique_notes,
        recommended_rest_seconds, dumbbell_weight_mode, is_favorite, is_archived, is_system,
        created_at, updated_at
      ) VALUES (
        'e2', NULL, 'Плавание', 'swimming', 'swimming', NULL, NULL,
        NULL, NULL, 0, 0, 0, 't0', 't0'
      );
      INSERT INTO equipment (id, name, available_weights_json, is_archived, created_at, updated_at)
      VALUES ('eq1', 'Блок', '[]', 0, 't0', 't0');
    `);

    db.exec(extractMigrationSql());

    const row = db.prepare('SELECT icon_key, name FROM exercises WHERE id = ?').get('e1') as {
      icon_key: string;
      name: string;
    };
    expect(row.name).toBe('Жим');
    expect(row.icon_key).toBe('eq_dumbbell');

    const swim = db.prepare('SELECT icon_key FROM exercises WHERE id = ?').get('e2') as {
      icon_key: string;
    };
    expect(swim.icon_key).toBe('cardio_swim');

    db.prepare(
      `INSERT INTO exercise_photos (
        id, exercise_id, relative_path, caption, sort_order, is_primary, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run('p1', 'e1', 'photos/exercises/e1/p1.jpg', null, 0, 1, 't1', 't1');

    db.prepare(
      `INSERT INTO equipment_photos (
        id, equipment_id, relative_path, caption, sort_order, is_primary, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run('p2', 'eq1', 'photos/equipment/eq1/p2.jpg', 'рукоятка', 0, 1, 't1', 't1');

    const photos = db.prepare('SELECT COUNT(*) AS c FROM exercise_photos').get() as { c: number };
    const eqPhotos = db.prepare('SELECT COUNT(*) AS c FROM equipment_photos').get() as {
      c: number;
    };
    expect(photos.c).toBe(1);
    expect(eqPhotos.c).toBe(1);

    expect(() =>
      db
        .prepare(
          `INSERT INTO exercise_photos (
            id, exercise_id, relative_path, caption, sort_order, is_primary, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run('p3', 'e1', 'photos/exercises/e1/p3.jpg', null, 1, 1, 't2', 't2'),
    ).toThrow();
  });
});
