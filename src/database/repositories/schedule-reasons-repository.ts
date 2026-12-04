import type { SQLiteDatabase } from 'expo-sqlite';

import { parseStoredRow, toDbFlag } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import {
  scheduleChangeReasonSchema,
  type ScheduleChangeReason,
} from '@/domain/schedule/schemas';

type ReasonRow = {
  id: string;
  code: string;
  name: string;
  category: string;
  is_system: number;
  is_archived: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type ScheduleReasonListOptions = {
  includeArchived?: boolean;
};

function mapReason(row: ReasonRow): ScheduleChangeReason {
  return parseStoredRow(
    scheduleChangeReasonSchema,
    {
      id: row.id,
      code: row.code,
      name: row.name,
      category: row.category,
      isSystem: row.is_system === 1,
      isArchived: row.is_archived === 1,
      sortOrder: row.sort_order,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'причина расписания',
  );
}

export async function getScheduleChangeReason(
  db: SQLiteDatabase,
  id: string,
): Promise<ScheduleChangeReason | null> {
  const row = await db.getFirstAsync<ReasonRow>(
    'SELECT * FROM schedule_change_reasons WHERE id = ? LIMIT 1',
    id,
  );
  return row ? mapReason(row) : null;
}

export async function getScheduleChangeReasonByCode(
  db: SQLiteDatabase,
  code: string,
): Promise<ScheduleChangeReason | null> {
  const row = await db.getFirstAsync<ReasonRow>(
    'SELECT * FROM schedule_change_reasons WHERE code = ? LIMIT 1',
    code,
  );
  return row ? mapReason(row) : null;
}

export async function listScheduleChangeReasons(
  db: SQLiteDatabase,
  options: ScheduleReasonListOptions = {},
): Promise<ScheduleChangeReason[]> {
  const where = options.includeArchived ? '' : 'WHERE is_archived = 0';
  const rows = await db.getAllAsync<ReasonRow>(
    `SELECT * FROM schedule_change_reasons ${where} ORDER BY sort_order ASC, name ASC`,
  );
  return rows.map(mapReason);
}

export async function insertScheduleChangeReason(
  db: SQLiteDatabase,
  reason: ScheduleChangeReason,
): Promise<ScheduleChangeReason> {
  const parsed = scheduleChangeReasonSchema.parse(reason);
  try {
    await db.runAsync(
      `INSERT INTO schedule_change_reasons (
        id, code, name, category, is_system, is_archived, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      parsed.id,
      parsed.code,
      parsed.name,
      parsed.category,
      toDbFlag(parsed.isSystem),
      toDbFlag(parsed.isArchived),
      parsed.sortOrder,
      parsed.createdAt,
      parsed.updatedAt,
    );
  } catch (error) {
    rethrowConstraint(error, 'Причина с таким кодом уже есть.');
  }
  return parsed;
}

export async function updateScheduleChangeReason(
  db: SQLiteDatabase,
  reason: ScheduleChangeReason,
): Promise<ScheduleChangeReason> {
  const parsed = scheduleChangeReasonSchema.parse(reason);
  const current = await getScheduleChangeReason(db, parsed.id);
  if (!current) {
    throw new Error('Причина не найдена.');
  }
  if (current.code !== parsed.code) {
    throw new Error('Код причины менять нельзя.');
  }
  if (current.isSystem !== parsed.isSystem) {
    throw new Error('Признак системной причины менять нельзя.');
  }
  if (current.createdAt !== parsed.createdAt) {
    throw new Error('Дату создания причины менять нельзя.');
  }
  if (current.isSystem && (current.name !== parsed.name || current.category !== parsed.category)) {
    throw new Error('Название и категорию системной причины менять нельзя.');
  }

  await db.runAsync(
    `UPDATE schedule_change_reasons SET
      name = ?, category = ?, is_archived = ?, sort_order = ?, updated_at = ?
    WHERE id = ?`,
    parsed.name,
    parsed.category,
    toDbFlag(parsed.isArchived),
    parsed.sortOrder,
    parsed.updatedAt,
    parsed.id,
  );
  return parsed;
}

export async function deleteScheduleChangeReason(db: SQLiteDatabase, id: string): Promise<void> {
  const current = await getScheduleChangeReason(db, id);
  if (!current) {
    throw new Error('Причина не найдена.');
  }
  if (current.isSystem) {
    throw new Error('Системную причину нельзя удалить.');
  }

  try {
    await db.runAsync('DELETE FROM schedule_change_reasons WHERE id = ? AND is_system = 0', id);
  } catch (error) {
    rethrowConstraint(error, 'Причина уже указана в событиях расписания и не может быть удалена.');
  }
}
