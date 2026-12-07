import type { SQLiteDatabase } from 'expo-sqlite';

import { createId } from '@/utils/id';
import { getProgram } from '@/database/repositories/programs-repository';
import { assertProgramVersionIsDraft } from '@/database/repositories/program-version-guard';
import { parseStoredRow } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import {
  insertWorkoutTemplateItem,
  listWorkoutTemplateItems,
} from '@/database/repositories/workout-template-items-repository';
import {
  insertWorkoutTemplate,
  listWorkoutTemplates,
} from '@/database/repositories/workout-templates-repository';
import {
  programVersionSchema,
  type ProgramVersion,
  type ProgramVersionTree,
  type WorkoutTemplateWithItems,
} from '@/domain/programs/schemas';
import { parseRestPolicyJson, serializeRestPolicy } from '@/domain/workout/rest-policy';

type VersionRow = {
  id: string;
  program_id: string;
  version_number: number;
  status: string;
  source: string;
  comment: string | null;
  change_reason: string | null;
  rest_policy_json?: string | null;
  created_at: string;
  published_at: string | null;
};

function mapVersion(row: VersionRow): ProgramVersion {
  return parseStoredRow(
    programVersionSchema,
    {
      id: row.id,
      programId: row.program_id,
      versionNumber: row.version_number,
      status: row.status,
      source: row.source,
      comment: row.comment,
      changeReason: row.change_reason,
      restPolicy: parseRestPolicyJson(row.rest_policy_json),
      createdAt: row.created_at,
      publishedAt: row.published_at,
    },
    'версия программы',
  );
}

export async function getProgramVersion(
  db: SQLiteDatabase,
  id: string,
): Promise<ProgramVersion | null> {
  const row = await db.getFirstAsync<VersionRow>(
    'SELECT * FROM program_versions WHERE id = ? LIMIT 1',
    id,
  );
  return row ? mapVersion(row) : null;
}

export async function listProgramVersions(
  db: SQLiteDatabase,
  programId: string,
): Promise<ProgramVersion[]> {
  const rows = await db.getAllAsync<VersionRow>(
    `SELECT * FROM program_versions
     WHERE program_id = ?
     ORDER BY version_number DESC`,
    programId,
  );
  return rows.map(mapVersion);
}

export async function getDraftProgramVersion(
  db: SQLiteDatabase,
  programId: string,
): Promise<ProgramVersion | null> {
  const row = await db.getFirstAsync<VersionRow>(
    `SELECT * FROM program_versions
     WHERE program_id = ? AND status = 'draft'
     LIMIT 1`,
    programId,
  );
  return row ? mapVersion(row) : null;
}

export async function getLatestPublishedProgramVersion(
  db: SQLiteDatabase,
  programId: string,
): Promise<ProgramVersion | null> {
  const row = await db.getFirstAsync<VersionRow>(
    `SELECT * FROM program_versions
     WHERE program_id = ? AND status = 'published'
     ORDER BY version_number DESC
     LIMIT 1`,
    programId,
  );
  return row ? mapVersion(row) : null;
}

async function nextVersionNumber(db: SQLiteDatabase, programId: string): Promise<number> {
  const row = await db.getFirstAsync<{ max_number: number | null }>(
    'SELECT MAX(version_number) AS max_number FROM program_versions WHERE program_id = ?',
    programId,
  );
  return (row?.max_number ?? 0) + 1;
}

export async function insertDraftProgramVersion(
  db: SQLiteDatabase,
  version: ProgramVersion,
): Promise<ProgramVersion> {
  const parsed = programVersionSchema.parse(version);
  if (parsed.status !== 'draft') {
    throw new Error('Новая версия создаётся как черновик.');
  }
  if (parsed.publishedAt !== null) {
    throw new Error('У черновика не должно быть даты публикации.');
  }

  const program = await getProgram(db, parsed.programId);
  if (!program) {
    throw new Error('Программа не найдена.');
  }

  const expectedNumber = await nextVersionNumber(db, parsed.programId);
  if (parsed.versionNumber !== expectedNumber) {
    throw new Error('Номер версии должен идти следующим, без пропусков.');
  }

  try {
    await db.runAsync(
      `INSERT INTO program_versions (
        id, program_id, version_number, status, source, comment, change_reason,
        rest_policy_json, created_at, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      parsed.id,
      parsed.programId,
      parsed.versionNumber,
      parsed.status,
      parsed.source,
      parsed.comment,
      parsed.changeReason,
      serializeRestPolicy(parsed.restPolicy),
      parsed.createdAt,
      parsed.publishedAt,
    );
  } catch (error) {
    rethrowConstraint(error, 'У программы уже есть черновик или версия с таким номером.');
  }

  return parsed;
}

export async function updateDraftProgramVersion(
  db: SQLiteDatabase,
  version: ProgramVersion,
): Promise<ProgramVersion> {
  const parsed = programVersionSchema.parse(version);
  const current = await getProgramVersion(db, parsed.id);
  if (!current) {
    throw new Error('Версия программы не найдена.');
  }
  if (current.programId !== parsed.programId || current.versionNumber !== parsed.versionNumber) {
    throw new Error('Программу и номер версии менять нельзя.');
  }
  if (current.createdAt !== parsed.createdAt) {
    throw new Error('Дату создания версии менять нельзя.');
  }
  if (parsed.status !== 'draft' || parsed.publishedAt !== null) {
    throw new Error('Черновик публикуется отдельным действием.');
  }

  await assertProgramVersionIsDraft(db, parsed.id);
  await db.runAsync(
    `UPDATE program_versions SET source = ?, comment = ?, change_reason = ?, rest_policy_json = ? WHERE id = ?`,
    parsed.source,
    parsed.comment,
    parsed.changeReason,
    serializeRestPolicy(parsed.restPolicy),
    parsed.id,
  );
  return parsed;
}

export async function publishProgramVersion(
  db: SQLiteDatabase,
  versionId: string,
  publishedAt: string,
): Promise<ProgramVersion> {
  await assertProgramVersionIsDraft(db, versionId);
  await db.runAsync(
    `UPDATE program_versions SET status = 'published', published_at = ? WHERE id = ? AND status = 'draft'`,
    publishedAt,
    versionId,
  );
  const published = await getProgramVersion(db, versionId);
  if (!published || published.status !== 'published') {
    throw new Error('Не удалось опубликовать версию программы.');
  }
  return published;
}

export async function deleteDraftProgramVersion(db: SQLiteDatabase, versionId: string): Promise<void> {
  const current = await getProgramVersion(db, versionId);
  if (!current) {
    throw new Error('Версия программы не найдена.');
  }
  if (current.status !== 'draft') {
    throw new Error('Опубликованную версию удалять нельзя.');
  }

  try {
    await db.runAsync(`DELETE FROM program_versions WHERE id = ? AND status = 'draft'`, versionId);
  } catch (error) {
    rethrowConstraint(error, 'Черновик уже используется и не может быть удалён.');
  }
}

export async function getProgramVersionTree(
  db: SQLiteDatabase,
  versionId: string,
): Promise<ProgramVersionTree | null> {
  const version = await getProgramVersion(db, versionId);
  if (!version) {
    return null;
  }

  const templates = await listWorkoutTemplates(db, versionId);
  const withItems: WorkoutTemplateWithItems[] = [];
  for (const template of templates) {
    const items = await listWorkoutTemplateItems(db, template.id);
    withItems.push({ ...template, items });
  }

  return { version, templates: withItems };
}

/**
 * Копирует снимок версии в новый черновик.
 * logical_template_id и logical_item_id сохраняются, строки получают новые id.
 */
export async function cloneProgramVersionAsDraft(
  db: SQLiteDatabase,
  sourceVersionId: string,
  meta: Pick<ProgramVersion, 'id' | 'source' | 'comment' | 'changeReason' | 'createdAt'>,
): Promise<ProgramVersion> {
  const source = await getProgramVersion(db, sourceVersionId);
  if (!source) {
    throw new Error('Исходная версия программы не найдена.');
  }

  const existingDraft = await getDraftProgramVersion(db, source.programId);
  if (existingDraft) {
    throw new Error('Сначала опубликуйте или удалите текущий черновик.');
  }

  const tree = await getProgramVersionTree(db, source.id);
  if (!tree) {
    throw new Error('Исходная версия программы не найдена.');
  }

  const draft = programVersionSchema.parse({
    id: meta.id,
    programId: source.programId,
    versionNumber: (await nextVersionNumber(db, source.programId)),
    status: 'draft',
    source: meta.source,
    comment: meta.comment,
    changeReason: meta.changeReason,
    restPolicy: source.restPolicy,
    createdAt: meta.createdAt,
    publishedAt: null,
  });

  await db.withTransactionAsync(async () => {
    await insertDraftProgramVersion(db, draft);
    for (const template of tree.templates) {
      const templateId = createId();
      await insertWorkoutTemplate(db, {
        ...template,
        id: templateId,
        programVersionId: draft.id,
        createdAt: meta.createdAt,
        updatedAt: meta.createdAt,
      });
      for (const item of template.items) {
        await insertWorkoutTemplateItem(
          db,
          {
            ...item,
            id: createId(),
            templateId,
            createdAt: meta.createdAt,
            updatedAt: meta.createdAt,
          },
          { preserveSnapshot: true },
        );
      }
    }
  });

  return draft;
}
