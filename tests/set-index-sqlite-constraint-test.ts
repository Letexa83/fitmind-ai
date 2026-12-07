/**
 * @jest-environment node
 *
 * Проверка CHECK/UNIQUE set_index на реальном SQLite (node:sqlite),
 * без Expo runtime. Воспроизводит дефект 1000+index и проверяет безопасный сдвиг.
 */
// @ts-nocheck — node:sqlite / node:module вне types:["jest"] проекта Expo.
import {
  allocateNextSetIndex,
  planShiftDownAfterDelete,
} from '@/domain/workout/set-index';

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

function createStrengthSetsDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE strength_sets (
      id TEXT PRIMARY KEY NOT NULL,
      workout_item_id TEXT NOT NULL,
      set_index INTEGER NOT NULL,
      weight_kg REAL,
      reps INTEGER,
      set_type TEXT NOT NULL,
      status TEXT NOT NULL,
      CHECK (set_index BETWEEN 1 AND 100)
    );
    CREATE UNIQUE INDEX idx_strength_sets_item_index
      ON strength_sets (workout_item_id, set_index);
  `);
  return db;
}

function seed(
  db: SqliteDb,
  rows: { id: string; index: number; weight: number; reps: number; type?: string }[],
) {
  const insert = db.prepare(
    `INSERT INTO strength_sets
      (id, workout_item_id, set_index, weight_kg, reps, set_type, status)
     VALUES (?, 'item-1', ?, ?, ?, ?, 'CONFIRMED')`,
  );
  for (const row of rows) {
    insert.run(row.id, row.index, row.weight, row.reps, row.type ?? 'WORKING');
  }
}

function list(db: SqliteDb) {
  return db
    .prepare(
      `SELECT id, set_index AS setIndex, weight_kg AS weight, reps, set_type AS setType
       FROM strength_sets ORDER BY set_index ASC`,
    )
    .all() as {
    id: string;
    setIndex: number;
    weight: number;
    reps: number;
    setType: string;
  }[];
}

function safeDeleteAndShift(db: SqliteDb, deletedId: string) {
  const row = db
    .prepare(`SELECT set_index AS setIndex FROM strength_sets WHERE id = ?`)
    .get(deletedId) as { setIndex: number } | undefined;
  if (!row) {
    throw new Error('missing');
  }
  const deletedIndex = row.setIndex;
  db.exec('BEGIN');
  try {
    db.prepare(`DELETE FROM strength_sets WHERE id = ?`).run(deletedId);
    const remaining = list(db).map((item) => item.setIndex);
    const plan = planShiftDownAfterDelete(remaining, deletedIndex);
    const update = db.prepare(
      `UPDATE strength_sets SET set_index = ? WHERE workout_item_id = 'item-1' AND set_index = ?`,
    );
    for (const step of plan) {
      update.run(step.to, step.from);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

describe('SQLite CHECK/UNIQUE при удалении подхода', () => {
  test('старый алгоритм 1000+index падает на CHECK', () => {
    const db = createStrengthSetsDb();
    seed(db, [
      { id: 'a', index: 1, weight: 10, reps: 10 },
      { id: 'b', index: 2, weight: 12, reps: 8 },
      { id: 'c', index: 3, weight: 14, reps: 6 },
    ]);
    expect(() => {
      db.prepare(`UPDATE strength_sets SET set_index = ? WHERE id = ?`).run(1000 + 2, 'b');
    }).toThrow(/CHECK constraint failed/i);
  });

  test('безопасный сдвиг: удаление первого/среднего/последнего сохраняет id и факты', () => {
    const db = createStrengthSetsDb();
    seed(db, [
      { id: 'w', index: 1, weight: 5, reps: 15, type: 'WARMUP' },
      { id: 'a', index: 2, weight: 12, reps: 12 },
      { id: 'b', index: 3, weight: 12, reps: 12 },
      { id: 'c', index: 4, weight: 10, reps: 10 },
      { id: 'd', index: 5, weight: 10, reps: 9 },
    ]);

    safeDeleteAndShift(db, 'b');
    let rows = list(db);
    expect(rows.map((r) => r.id)).toEqual(['w', 'a', 'c', 'd']);
    expect(rows.map((r) => r.setIndex)).toEqual([1, 2, 3, 4]);
    expect(rows.find((r) => r.id === 'c')).toMatchObject({ weight: 10, reps: 10 });
    expect(rows.find((r) => r.id === 'd')).toMatchObject({ weight: 10, reps: 9 });

    safeDeleteAndShift(db, 'w');
    rows = list(db);
    expect(rows.map((r) => r.id)).toEqual(['a', 'c', 'd']);
    expect(rows.map((r) => r.setIndex)).toEqual([1, 2, 3]);

    safeDeleteAndShift(db, 'd');
    rows = list(db);
    expect(rows.map((r) => r.id)).toEqual(['a', 'c']);
    expect(rows.map((r) => r.setIndex)).toEqual([1, 2]);
  });

  test('удаление единственного подхода и добавление нового в пределах 1..100', () => {
    const db = createStrengthSetsDb();
    seed(db, [{ id: 'only', index: 1, weight: 20, reps: 5 }]);
    safeDeleteAndShift(db, 'only');
    expect(list(db)).toEqual([]);

    const next = allocateNextSetIndex([]);
    expect(next).toBe(1);
    db.prepare(
      `INSERT INTO strength_sets
        (id, workout_item_id, set_index, weight_kg, reps, set_type, status)
       VALUES ('new', 'item-1', ?, 20, 5, 'WORKING', 'PLANNED')`,
    ).run(next);
    expect(list(db)[0]?.setIndex).toBe(1);
  });

  test('откат транзакции при искусственной ошибке оставляет данные', () => {
    const db = createStrengthSetsDb();
    seed(db, [
      { id: 'a', index: 1, weight: 10, reps: 10 },
      { id: 'b', index: 2, weight: 12, reps: 8 },
      { id: 'c', index: 3, weight: 14, reps: 6 },
    ]);
    db.exec('BEGIN');
    try {
      db.prepare(`DELETE FROM strength_sets WHERE id = ?`).run('b');
      // Искусственно нарушаем CHECK, как старый алгоритм.
      db.prepare(`UPDATE strength_sets SET set_index = ? WHERE id = ?`).run(1001, 'c');
      db.exec('COMMIT');
      throw new Error('должно было упасть');
    } catch {
      db.exec('ROLLBACK');
    }
    // После ROLLBACK исходные строки на месте — но DELETE внутри той же
    // незакоммиченной транзакции тоже откатывается.
    const rows = list(db);
    expect(rows.map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(rows.map((r) => r.setIndex)).toEqual([1, 2, 3]);
  });

  test('лимит 100: INSERT 101 падает на CHECK', () => {
    const db = createStrengthSetsDb();
    expect(() => {
      db.prepare(
        `INSERT INTO strength_sets
          (id, workout_item_id, set_index, weight_kg, reps, set_type, status)
         VALUES ('x', 'item-1', 101, 10, 5, 'WORKING', 'PLANNED')`,
      ).run();
    }).toThrow(/CHECK constraint failed/i);
  });
});
