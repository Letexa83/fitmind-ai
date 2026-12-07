import type { SQLiteDatabase } from 'expo-sqlite';

import {
  equipmentSchema,
  exerciseEquipmentLinkSchema,
  type Equipment,
  type ExerciseEquipmentLink,
} from '@/domain/equipment/schemas';
import { parseJsonValue, parseStoredRow, toDbFlag } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import { normalizeSearch } from '@/utils/search-normalize';

type EquipmentRow = {
  id: string;
  catalog_key: string | null;
  name: string;
  manufacturer: string | null;
  model: string | null;
  gym_name: string | null;
  location_label: string | null;
  seat_position: string | null;
  backrest_position: string | null;
  handle_settings: string | null;
  weight_min_kg: number | null;
  weight_max_kg: number | null;
  weight_step_kg: number | null;
  available_weights_json: string;
  comments: string | null;
  is_archived: number;
  created_at: string;
  updated_at: string;
};

type LinkRow = {
  exercise_id: string;
  equipment_id: string;
  created_at: string;
};

export type EquipmentListOptions = {
  includeArchived?: boolean;
  nameQuery?: string;
  withPhotosOnly?: boolean;
};

function mapEquipment(row: EquipmentRow): Equipment {
  return parseStoredRow(
    equipmentSchema,
    {
      id: row.id,
      catalogKey: row.catalog_key ?? null,
      name: row.name,
      manufacturer: row.manufacturer,
      model: row.model,
      gymName: row.gym_name,
      locationLabel: row.location_label,
      seatPosition: row.seat_position,
      backrestPosition: row.backrest_position,
      handleSettings: row.handle_settings,
      weightMinKg: row.weight_min_kg,
      weightMaxKg: row.weight_max_kg,
      weightStepKg: row.weight_step_kg,
      availableWeightsKg: parseJsonValue(row.available_weights_json, 'тренажёр'),
      comments: row.comments,
      isArchived: row.is_archived === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'тренажёр',
  );
}

export async function getEquipmentByCatalogKey(
  db: SQLiteDatabase,
  catalogKey: string,
): Promise<Equipment | null> {
  const row = await db.getFirstAsync<EquipmentRow>(
    'SELECT * FROM equipment WHERE catalog_key = ? LIMIT 1',
    catalogKey,
  );
  return row ? mapEquipment(row) : null;
}

function mapLink(row: LinkRow): ExerciseEquipmentLink {
  return parseStoredRow(
    exerciseEquipmentLinkSchema,
    {
      exerciseId: row.exercise_id,
      equipmentId: row.equipment_id,
      createdAt: row.created_at,
    },
    'связь упражнения и тренажёра',
  );
}

export async function getEquipment(db: SQLiteDatabase, id: string): Promise<Equipment | null> {
  const row = await db.getFirstAsync<EquipmentRow>(
    'SELECT * FROM equipment WHERE id = ? LIMIT 1',
    id,
  );
  return row ? mapEquipment(row) : null;
}

export async function listEquipment(
  db: SQLiteDatabase,
  options: EquipmentListOptions = {},
): Promise<Equipment[]> {
  const clauses: string[] = [];
  if (!options.includeArchived) {
    clauses.push('is_archived = 0');
  }
  if (options.withPhotosOnly) {
    clauses.push(
      `EXISTS (
        SELECT 1 FROM equipment_photos ep
        WHERE ep.equipment_id = equipment.id
      )`,
    );
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await db.getAllAsync<EquipmentRow>(`SELECT * FROM equipment ${where}`);
  const equipment = rows.map(mapEquipment);
  const needle = normalizeSearch(options.nameQuery);
  const filtered = needle
    ? equipment.filter((item) => normalizeSearch(item.name).includes(needle))
    : equipment;
  return filtered.sort((left, right) => left.name.localeCompare(right.name, 'ru'));
}

export async function insertEquipment(db: SQLiteDatabase, equipment: Equipment): Promise<Equipment> {
  const parsed = equipmentSchema.parse(equipment);
  try {
    await db.runAsync(
      `INSERT INTO equipment (
        id, catalog_key, name, manufacturer, model, gym_name, location_label, seat_position,
        backrest_position, handle_settings, weight_min_kg, weight_max_kg, weight_step_kg,
        available_weights_json, comments, is_archived, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      parsed.id,
      parsed.catalogKey,
      parsed.name,
      parsed.manufacturer,
      parsed.model,
      parsed.gymName,
      parsed.locationLabel,
      parsed.seatPosition,
      parsed.backrestPosition,
      parsed.handleSettings,
      parsed.weightMinKg,
      parsed.weightMaxKg,
      parsed.weightStepKg,
      JSON.stringify(parsed.availableWeightsKg),
      parsed.comments,
      toDbFlag(parsed.isArchived),
      parsed.createdAt,
      parsed.updatedAt,
    );
  } catch (error) {
    rethrowConstraint(error, 'Оборудование с таким служебным ключом уже есть.');
  }
  return parsed;
}

export async function updateEquipment(db: SQLiteDatabase, equipment: Equipment): Promise<Equipment> {
  const parsed = equipmentSchema.parse(equipment);
  const current = await getEquipment(db, parsed.id);
  if (!current) {
    throw new Error('Тренажёр не найден.');
  }
  if (current.createdAt !== parsed.createdAt) {
    throw new Error('Дату создания тренажёра менять нельзя.');
  }
  if (current.catalogKey !== parsed.catalogKey) {
    throw new Error('Служебный ключ тренажёра менять нельзя.');
  }

  const result = await db.runAsync(
    `UPDATE equipment SET
      name = ?, manufacturer = ?, model = ?, gym_name = ?, location_label = ?,
      seat_position = ?, backrest_position = ?, handle_settings = ?,
      weight_min_kg = ?, weight_max_kg = ?, weight_step_kg = ?, available_weights_json = ?,
      comments = ?, is_archived = ?, updated_at = ?
    WHERE id = ?`,
    parsed.name,
    parsed.manufacturer,
    parsed.model,
    parsed.gymName,
    parsed.locationLabel,
    parsed.seatPosition,
    parsed.backrestPosition,
    parsed.handleSettings,
    parsed.weightMinKg,
    parsed.weightMaxKg,
    parsed.weightStepKg,
    JSON.stringify(parsed.availableWeightsKg),
    parsed.comments,
    toDbFlag(parsed.isArchived),
    parsed.updatedAt,
    parsed.id,
  );

  if (result.changes === 0) {
    throw new Error('Тренажёр не найден.');
  }
  return parsed;
}

export async function deleteEquipment(db: SQLiteDatabase, id: string): Promise<void> {
  try {
    const result = await db.runAsync('DELETE FROM equipment WHERE id = ?', id);
    if (result.changes === 0) {
      throw new Error('Тренажёр не найден.');
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'Тренажёр не найден.') {
      throw error;
    }
    rethrowConstraint(
      error,
      'Тренажёр используется в программе или тренировке. Его можно архивировать, но не удалять.',
    );
  }
}

export async function listEquipmentForExercise(
  db: SQLiteDatabase,
  exerciseId: string,
): Promise<Equipment[]> {
  const rows = await db.getAllAsync<EquipmentRow>(
    `SELECT equipment.*
     FROM equipment
     INNER JOIN exercise_equipment ON exercise_equipment.equipment_id = equipment.id
     WHERE exercise_equipment.exercise_id = ?
     ORDER BY equipment.name`,
    exerciseId,
  );
  return rows.map(mapEquipment);
}

export async function listExerciseLinksForEquipment(
  db: SQLiteDatabase,
  equipmentId: string,
): Promise<ExerciseEquipmentLink[]> {
  const rows = await db.getAllAsync<LinkRow>(
    `SELECT exercise_id, equipment_id, created_at
     FROM exercise_equipment
     WHERE equipment_id = ?
     ORDER BY created_at`,
    equipmentId,
  );
  return rows.map(mapLink);
}

export async function linkExerciseEquipment(
  db: SQLiteDatabase,
  link: ExerciseEquipmentLink,
): Promise<void> {
  const parsed = exerciseEquipmentLinkSchema.parse(link);
  try {
    await db.runAsync(
      `INSERT INTO exercise_equipment (exercise_id, equipment_id, created_at) VALUES (?, ?, ?)`,
      parsed.exerciseId,
      parsed.equipmentId,
      parsed.createdAt,
    );
  } catch (error) {
    rethrowConstraint(error, 'Это упражнение уже связано с выбранным тренажёром.');
  }
}

export async function unlinkExerciseEquipment(
  db: SQLiteDatabase,
  exerciseId: string,
  equipmentId: string,
): Promise<void> {
  await db.runAsync(
    'DELETE FROM exercise_equipment WHERE exercise_id = ? AND equipment_id = ?',
    exerciseId,
    equipmentId,
  );
}
