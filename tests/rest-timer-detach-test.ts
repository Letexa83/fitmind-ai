/**
 * @jest-environment node
 *
 * FOREIGN KEY rest_timers.strength_set_id → strength_sets ON DELETE RESTRICT:
 * удаление подхода должно сначала отвязать таймеры (в т.ч. COMPLETED).
 */
// @ts-nocheck — node:sqlite вне types:["jest"] проекта Expo.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite');

describe('detach rest_timers перед удалением подхода', () => {
  test('COMPLETED таймер блокирует DELETE, после detach — нет', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE strength_sets (id TEXT PRIMARY KEY NOT NULL);
      CREATE TABLE rest_timers (
        id TEXT PRIMARY KEY NOT NULL,
        strength_set_id TEXT,
        status TEXT NOT NULL,
        FOREIGN KEY (strength_set_id) REFERENCES strength_sets (id) ON DELETE RESTRICT
      );
    `);
    db.prepare(`INSERT INTO strength_sets (id) VALUES (?)`).run('set-1');
    db.prepare(
      `INSERT INTO rest_timers (id, strength_set_id, status) VALUES (?, ?, ?)`,
    ).run('timer-1', 'set-1', 'COMPLETED');

    expect(() => {
      db.prepare(`DELETE FROM strength_sets WHERE id = ?`).run('set-1');
    }).toThrow(/FOREIGN KEY constraint failed/i);

    db.prepare(
      `UPDATE rest_timers
       SET status = CASE WHEN status IN ('RUNNING', 'PAUSED') THEN 'CANCELLED' ELSE status END,
           strength_set_id = NULL
       WHERE strength_set_id = ?`,
    ).run('set-1');

    db.prepare(`DELETE FROM strength_sets WHERE id = ?`).run('set-1');
    const left = db.prepare(`SELECT strength_set_id FROM rest_timers WHERE id = ?`).get('timer-1');
    expect(left.strength_set_id).toBeNull();
  });
});
