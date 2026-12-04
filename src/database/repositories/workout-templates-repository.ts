import type { SQLiteDatabase } from 'expo-sqlite';

import {
  workoutTemplateSchema,
  type WorkoutTemplate,
} from '@/domain/programs/schemas';
import { parseJsonValue, parseStoredRow } from '@/database/repositories/row-parse';
import { assertProgramVersionIsDraft } from '@/database/repositories/program-version-guard';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';

type TemplateRow = {
  id: string;
  program_version_id: string;
  logical_template_id: string;
  name: string;
  sort_order: number;
  weekdays_json: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

function mapTemplate(row: TemplateRow): WorkoutTemplate {
  return parseStoredRow(
    workoutTemplateSchema,
    {
      id: row.id,
      programVersionId: row.program_version_id,
      logicalTemplateId: row.logical_template_id,
      name: row.name,
      sortOrder: row.sort_order,
      weekdays: parseJsonValue(row.weekdays_json, 'шаблон тренировки'),
      notes: row.notes,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    'шаблон тренировки',
  );
}

export async function getWorkoutTemplate(
  db: SQLiteDatabase,
  id: string,
): Promise<WorkoutTemplate | null> {
  const row = await db.getFirstAsync<TemplateRow>(
    'SELECT * FROM workout_templates WHERE id = ? LIMIT 1',
    id,
  );
  return row ? mapTemplate(row) : null;
}

export async function listWorkoutTemplates(
  db: SQLiteDatabase,
  programVersionId: string,
): Promise<WorkoutTemplate[]> {
  const rows = await db.getAllAsync<TemplateRow>(
    `SELECT * FROM workout_templates
     WHERE program_version_id = ?
     ORDER BY sort_order ASC, name ASC`,
    programVersionId,
  );
  return rows.map(mapTemplate);
}

export async function insertWorkoutTemplate(
  db: SQLiteDatabase,
  template: WorkoutTemplate,
): Promise<WorkoutTemplate> {
  const parsed = workoutTemplateSchema.parse(template);
  await assertProgramVersionIsDraft(db, parsed.programVersionId);

  try {
    await db.runAsync(
      `INSERT INTO workout_templates (
        id, program_version_id, logical_template_id, name, sort_order, weekdays_json,
        notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      parsed.id,
      parsed.programVersionId,
      parsed.logicalTemplateId,
      parsed.name,
      parsed.sortOrder,
      JSON.stringify(parsed.weekdays),
      parsed.notes,
      parsed.createdAt,
      parsed.updatedAt,
    );
  } catch (error) {
    rethrowConstraint(error, 'Такой день уже есть в этой версии программы.');
  }

  return parsed;
}

export async function updateWorkoutTemplate(
  db: SQLiteDatabase,
  template: WorkoutTemplate,
): Promise<WorkoutTemplate> {
  const parsed = workoutTemplateSchema.parse(template);
  const current = await getWorkoutTemplate(db, parsed.id);
  if (!current) {
    throw new Error('Шаблон тренировочного дня не найден.');
  }
  if (current.programVersionId !== parsed.programVersionId) {
    throw new Error('Шаблон нельзя переносить в другую версию.');
  }
  if (current.logicalTemplateId !== parsed.logicalTemplateId) {
    throw new Error('Стабильный идентификатор дня менять нельзя.');
  }
  if (current.createdAt !== parsed.createdAt) {
    throw new Error('Дату создания шаблона менять нельзя.');
  }

  await assertProgramVersionIsDraft(db, parsed.programVersionId);
  await db.runAsync(
    `UPDATE workout_templates SET
      name = ?, sort_order = ?, weekdays_json = ?, notes = ?, updated_at = ?
    WHERE id = ?`,
    parsed.name,
    parsed.sortOrder,
    JSON.stringify(parsed.weekdays),
    parsed.notes,
    parsed.updatedAt,
    parsed.id,
  );
  return parsed;
}

export async function deleteWorkoutTemplate(db: SQLiteDatabase, id: string): Promise<void> {
  const current = await getWorkoutTemplate(db, id);
  if (!current) {
    throw new Error('Шаблон тренировочного дня не найден.');
  }
  await assertProgramVersionIsDraft(db, current.programVersionId);

  try {
    await db.runAsync('DELETE FROM workout_templates WHERE id = ?', id);
  } catch (error) {
    rethrowConstraint(
      error,
      'День уже стоит в календаре. Удалить его из опубликованной истории нельзя.',
    );
  }
}

export async function reorderWorkoutTemplates(
  db: SQLiteDatabase,
  programVersionId: string,
  orderedIds: readonly string[],
  updatedAt: string,
): Promise<void> {
  await assertProgramVersionIsDraft(db, programVersionId);
  const current = await listWorkoutTemplates(db, programVersionId);
  const currentIds = current.map((template) => template.id);
  if (
    orderedIds.length !== currentIds.length ||
    orderedIds.some((id) => !currentIds.includes(id))
  ) {
    throw new Error('Порядок дней должен содержать все шаблоны версии.');
  }

  await db.withTransactionAsync(async () => {
    for (let index = 0; index < orderedIds.length; index += 1) {
      await db.runAsync(
        'UPDATE workout_templates SET sort_order = ?, updated_at = ? WHERE id = ? AND program_version_id = ?',
        index,
        updatedAt,
        orderedIds[index],
        programVersionId,
      );
    }
  });
}
