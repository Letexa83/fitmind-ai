import type { SQLiteDatabase } from 'expo-sqlite';

import {
  cloneProgramVersionAsDraft,
  getDraftProgramVersion,
  getLatestPublishedProgramVersion,
  insertDraftProgramVersion,
  publishProgramVersion,
} from '@/database/repositories/program-versions-repository';
import {
  getProgram,
  insertProgram,
  setActiveProgram,
} from '@/database/repositories/programs-repository';
import { listWorkoutTemplates } from '@/database/repositories/workout-templates-repository';
import type { ProgramScheduleMode } from '@/domain/programs/constants';
import type { Program, ProgramVersion } from '@/domain/programs/schemas';
import { deleteFutureExcludedWorkouts } from '@/features/programs/program-admin';
import { programVersionReadinessError } from '@/features/programs/program-readiness';
import { ensureFixedHorizon } from '@/features/schedule/ensure-fixed-horizon';
import { formatDisplayDate } from '@/utils/display-date';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

export type CreateProgramInput = {
  name: string;
  description?: string | null;
  goal?: string | null;
  startDate?: string | null;
  cycleLengthWeeks?: number | null;
  durationDays?: number | null;
  scheduleMode: ProgramScheduleMode;
  targetWorkoutsPerWeek: number;
};

function emptyToNull(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export async function createProgramWithDraft(
  db: SQLiteDatabase,
  input: CreateProgramInput,
): Promise<{ program: Program; draft: ProgramVersion }> {
  const name = input.name.trim();
  if (name.length === 0) {
    throw new Error('Укажите название программы.');
  }

  const now = nowIsoUtc();
  const program = await insertProgram(db, {
    id: createId(),
    name,
    description: emptyToNull(input.description),
    goal: emptyToNull(input.goal),
    startDate: input.startDate ?? null,
    cycleLengthWeeks: input.cycleLengthWeeks ?? null,
    durationDays: input.durationDays ?? null,
    scheduleMode: input.scheduleMode,
    targetWorkoutsPerWeek: input.targetWorkoutsPerWeek,
    sequencePosition: 0,
    isActive: false,
    isArchived: false,
    createdAt: now,
    updatedAt: now,
  });

  const draft = await insertDraftProgramVersion(db, {
    id: createId(),
    programId: program.id,
    versionNumber: 1,
    status: 'draft',
    source: 'manual',
    comment: null,
    changeReason: null,
    createdAt: now,
    publishedAt: null,
  });

  return { program, draft };
}

async function assertReady(db: SQLiteDatabase, program: Program, versionId: string): Promise<void> {
  const templates = await listWorkoutTemplates(db, versionId);
  const message = programVersionReadinessError(program, templates);
  if (message) {
    throw new Error(message);
  }
}

export async function publishProgramDraft(
  db: SQLiteDatabase,
  programId: string,
): Promise<ProgramVersion> {
  const program = await getProgram(db, programId);
  if (!program) {
    throw new Error('Программа не найдена.');
  }
  const draft = await getDraftProgramVersion(db, programId);
  if (!draft) {
    throw new Error('Нет черновика для публикации.');
  }
  await assertReady(db, program, draft.id);
  const published = await publishProgramVersion(db, draft.id, nowIsoUtc());
  if (program.isActive) {
    await ensureFixedHorizon(db);
  }
  return published;
}

export async function copyPublishedProgramAsDraft(
  db: SQLiteDatabase,
  programId: string,
): Promise<ProgramVersion> {
  const published = await getLatestPublishedProgramVersion(db, programId);
  if (!published) {
    throw new Error('Нет опубликованной версии, которую можно скопировать.');
  }
  return cloneProgramVersionAsDraft(db, published.id, {
    id: createId(),
    source: 'manual',
    comment: null,
    changeReason: null,
    createdAt: nowIsoUtc(),
  });
}

export type ActivateProgramResult = {
  clearedExcluded: number;
  created: number;
  message: string;
};

/**
 * Делает программу активной. Для графика «по дням недели» снимает будущие
 * исключения после unpublish и заново заполняет календарь — иначе слоты
 * остаются «Искл.» и блокируют ключи дат.
 */
export async function activateProgram(
  db: SQLiteDatabase,
  programId: string,
): Promise<ActivateProgramResult> {
  const program = await getProgram(db, programId);
  if (!program) {
    throw new Error('Программа не найдена.');
  }
  if (program.isArchived) {
    throw new Error('Архивную программу нельзя сделать активной.');
  }
  const published = await getLatestPublishedProgramVersion(db, programId);
  if (!published) {
    throw new Error('Сначала опубликуйте версию хотя бы с одним тренировочным днём.');
  }
  await assertReady(db, program, published.id);
  await setActiveProgram(db, programId, nowIsoUtc());

  let clearedExcluded = 0;
  let created = 0;

  if (program.scheduleMode === 'fixed_weekly') {
    clearedExcluded = await deleteFutureExcludedWorkouts(db, programId);
    created = (await ensureFixedHorizon(db)).created;
  }

  return {
    clearedExcluded,
    created,
    message: buildActivateMessage({
      scheduleMode: program.scheduleMode,
      startDate: program.startDate,
      clearedExcluded,
      created,
    }),
  };
}

export function buildActivateMessage(input: {
  scheduleMode: ProgramScheduleMode;
  startDate: string | null;
  clearedExcluded: number;
  created: number;
}): string {
  if (input.scheduleMode === 'floating') {
    return 'Программа активна. Для плавающего графика назначьте даты вручную на экране «Сегодня» или в календаре.';
  }

  const parts = ['Программа активна.'];
  if (input.clearedExcluded > 0) {
    parts.push(`Снято исключений из плана: ${input.clearedExcluded}.`);
  }
  if (input.created > 0) {
    parts.push(`В календарь добавлено тренировок: ${input.created}.`);
    return parts.join(' ');
  }
  if (input.startDate) {
    parts.push(
      `Тренировки появятся с даты старта ${formatDisplayDate(input.startDate)}. Если в календаре всё ещё «Искл.» — откройте «Перепланировать календарь».`,
    );
    return parts.join(' ');
  }
  parts.push(
    'Если в календаре пусто или видны «Искл.» — откройте «Перепланировать календарь».',
  );
  return parts.join(' ');
}
