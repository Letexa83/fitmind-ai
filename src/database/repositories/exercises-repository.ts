import type { SQLiteDatabase } from 'expo-sqlite';

import type { ExerciseCategory } from '@/domain/exercises/constants';
import {
  exerciseSchema,
  type Exercise,
  type ExerciseMuscle,
} from '@/domain/exercises/schemas';
import type { MuscleGroupId } from '@/domain/profile/constants';
import { parseStoredRow, toDbFlag } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import { normalizeSearch } from '@/utils/search-normalize';

type ExerciseRow = {
  id: string;
  catalog_key: string | null;
  name: string;
  category: string;
  load_kind: string;
  technique_description: string | null;
  technique_notes: string | null;
  recommended_rest_seconds: number | null;
  dumbbell_weight_mode: string | null;
  icon_key: string | null;
  is_favorite: number;
  is_archived: number;
  is_system: number;
  created_at: string;
  updated_at: string;
};

type MuscleRow = {
  exercise_id: string;
  muscle_group: string;
  role: string;
};

export type ExerciseListOptions = {
  includeArchived?: boolean;
  favoritesOnly?: boolean;
  category?: ExerciseCategory;
  muscleGroup?: MuscleGroupId;
  nameQuery?: string;
  withPhotosOnly?: boolean;
};

function mapExercise(row: ExerciseRow, muscles: ExerciseMuscle[]): Exercise {
  return parseStoredRow(
    exerciseSchema,
    {
      id: row.id,
      catalogKey: row.catalog_key,
      name: row.name,
      category: row.category,
      loadKind: row.load_kind,
      techniqueDescription: row.technique_description,
      techniqueNotes: row.technique_notes,
      recommendedRestSeconds: row.recommended_rest_seconds,
      dumbbellWeightMode: row.dumbbell_weight_mode,
      iconKey: row.icon_key ?? null,
      isFavorite: row.is_favorite === 1,
      isArchived: row.is_archived === 1,
      isSystem: row.is_system === 1,
      muscles,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'упражнение',
  );
}

async function loadMusclesByExercise(
  db: SQLiteDatabase,
  exerciseIds: string[],
): Promise<Map<string, ExerciseMuscle[]>> {
  const grouped = new Map<string, ExerciseMuscle[]>();
  if (exerciseIds.length === 0) {
    return grouped;
  }

  const placeholders = exerciseIds.map(() => '?').join(', ');
  const rows = await db.getAllAsync<MuscleRow>(
    `SELECT exercise_id, muscle_group, role
     FROM exercise_muscles
     WHERE exercise_id IN (${placeholders})
     ORDER BY CASE role WHEN 'primary' THEN 0 ELSE 1 END, muscle_group`,
    ...exerciseIds,
  );

  for (const row of rows) {
    const list = grouped.get(row.exercise_id) ?? [];
    list.push({
      muscleGroup: row.muscle_group as ExerciseMuscle['muscleGroup'],
      role: row.role as ExerciseMuscle['role'],
    });
    grouped.set(row.exercise_id, list);
  }

  return grouped;
}

async function hydrateExercises(db: SQLiteDatabase, rows: ExerciseRow[]): Promise<Exercise[]> {
  const muscles = await loadMusclesByExercise(
    db,
    rows.map((row) => row.id),
  );
  const exercises: Exercise[] = [];
  for (const row of rows) {
    try {
      exercises.push(mapExercise(row, muscles.get(row.id) ?? []));
    } catch (error) {
      // Одна битая карточка не должна обрушивать весь справочник.
      console.warn(
        `[exercises] пропуск повреждённой записи ${row.id} (${row.name}):`,
        error instanceof Error ? error.message : error,
      );
    }
  }
  return exercises;
}

export async function getExercise(db: SQLiteDatabase, id: string): Promise<Exercise | null> {
  const row = await db.getFirstAsync<ExerciseRow>(
    'SELECT * FROM exercises WHERE id = ? LIMIT 1',
    id,
  );
  if (!row) {
    return null;
  }
  const [exercise] = await hydrateExercises(db, [row]);
  return exercise ?? null;
}

export async function getExerciseByCatalogKey(
  db: SQLiteDatabase,
  catalogKey: string,
): Promise<Exercise | null> {
  const row = await db.getFirstAsync<ExerciseRow>(
    'SELECT * FROM exercises WHERE catalog_key = ? LIMIT 1',
    catalogKey,
  );
  if (!row) {
    return null;
  }
  const [exercise] = await hydrateExercises(db, [row]);
  return exercise ?? null;
}

export async function listExercises(
  db: SQLiteDatabase,
  options: ExerciseListOptions = {},
): Promise<Exercise[]> {
  const clauses: string[] = [];
  const params: string[] = [];

  if (!options.includeArchived) {
    clauses.push('is_archived = 0');
  }
  if (options.favoritesOnly) {
    clauses.push('is_favorite = 1');
  }
  if (options.category) {
    clauses.push('category = ?');
    params.push(options.category);
  }
  if (options.muscleGroup) {
    clauses.push(
      `EXISTS (
        SELECT 1 FROM exercise_muscles em
        WHERE em.exercise_id = exercises.id AND em.muscle_group = ?
      )`,
    );
    params.push(options.muscleGroup);
  }
  if (options.withPhotosOnly) {
    clauses.push(
      `EXISTS (
        SELECT 1 FROM exercise_photos ep
        WHERE ep.exercise_id = exercises.id
      )`,
    );
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await db.getAllAsync<ExerciseRow>(
    `SELECT * FROM exercises ${where} ORDER BY name`,
    ...params,
  );
  const exercises = await hydrateExercises(db, rows);
  const needle = normalizeSearch(options.nameQuery);
  const filtered = needle
    ? exercises.filter((exercise) => normalizeSearch(exercise.name).includes(needle))
    : exercises;

  return filtered.sort((left, right) => left.name.localeCompare(right.name, 'ru'));
}

async function replaceExerciseMuscles(
  db: SQLiteDatabase,
  exerciseId: string,
  muscles: ExerciseMuscle[],
): Promise<void> {
  await db.runAsync('DELETE FROM exercise_muscles WHERE exercise_id = ?', exerciseId);
  for (const muscle of muscles) {
    await db.runAsync(
      `INSERT INTO exercise_muscles (exercise_id, muscle_group, role) VALUES (?, ?, ?)`,
      exerciseId,
      muscle.muscleGroup,
      muscle.role,
    );
  }
}

async function insertExerciseRow(db: SQLiteDatabase, exercise: Exercise): Promise<void> {
  await db.runAsync(
    `INSERT INTO exercises (
      id, catalog_key, name, category, load_kind, technique_description, technique_notes,
      recommended_rest_seconds, dumbbell_weight_mode, icon_key, is_favorite, is_archived, is_system,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    exercise.id,
    exercise.catalogKey,
    exercise.name,
    exercise.category,
    exercise.loadKind,
    exercise.techniqueDescription,
    exercise.techniqueNotes,
    exercise.recommendedRestSeconds,
    exercise.dumbbellWeightMode,
    exercise.iconKey,
    toDbFlag(exercise.isFavorite),
    toDbFlag(exercise.isArchived),
    toDbFlag(exercise.isSystem),
    exercise.createdAt,
    exercise.updatedAt,
  );
}

export async function insertExercise(db: SQLiteDatabase, exercise: Exercise): Promise<Exercise> {
  const parsed = exerciseSchema.parse(exercise);

  // Без собственной транзакции: импорт каталога уже открывает withTransactionAsync.
  // Вложенный BEGIN в SQLite даёт "cannot start a transaction within a transaction".
  try {
    await insertExerciseRow(db, parsed);
    await replaceExerciseMuscles(db, parsed.id, parsed.muscles);
  } catch (error) {
    rethrowConstraint(error, 'Упражнение с таким служебным ключом уже есть.');
  }

  return parsed;
}

export async function updateExercise(db: SQLiteDatabase, exercise: Exercise): Promise<Exercise> {
  const parsed = exerciseSchema.parse(exercise);
  const current = await getExercise(db, parsed.id);
  if (!current) {
    throw new Error('Упражнение не найдено.');
  }
  if (current.catalogKey !== parsed.catalogKey) {
    throw new Error('Служебный ключ упражнения менять нельзя.');
  }
  if (current.isSystem !== parsed.isSystem) {
    throw new Error('Признак системного упражнения менять нельзя.');
  }
  if (current.createdAt !== parsed.createdAt) {
    throw new Error('Дату создания упражнения менять нельзя.');
  }

  try {
    await db.runAsync(
      `UPDATE exercises SET
        name = ?, category = ?, load_kind = ?, technique_description = ?, technique_notes = ?,
        recommended_rest_seconds = ?, dumbbell_weight_mode = ?, icon_key = ?, is_favorite = ?,
        is_archived = ?, updated_at = ?
      WHERE id = ?`,
      parsed.name,
      parsed.category,
      parsed.loadKind,
      parsed.techniqueDescription,
      parsed.techniqueNotes,
      parsed.recommendedRestSeconds,
      parsed.dumbbellWeightMode,
      parsed.iconKey,
      toDbFlag(parsed.isFavorite),
      toDbFlag(parsed.isArchived),
      parsed.updatedAt,
      parsed.id,
    );
    await replaceExerciseMuscles(db, parsed.id, parsed.muscles);
  } catch (error) {
    rethrowConstraint(error, 'Не удалось сохранить упражнение.');
  }

  return parsed;
}

export async function deleteExercise(db: SQLiteDatabase, id: string): Promise<void> {
  try {
    const result = await db.runAsync('DELETE FROM exercises WHERE id = ?', id);
    if (result.changes === 0) {
      throw new Error('Упражнение не найдено.');
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'Упражнение не найдено.') {
      throw error;
    }
    rethrowConstraint(
      error,
      'Упражнение используется в программе или тренировке. Его можно архивировать, но не удалять.',
    );
  }
}
