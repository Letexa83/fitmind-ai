import type { SQLiteDatabase } from 'expo-sqlite';

import { getProgram, updateProgram } from '@/database/repositories/programs-repository';
import type { Program } from '@/domain/programs/schemas';
import { nowIsoUtc } from '@/utils/datetime';

export type ProgramMetaPatch = {
  name?: string;
  startDate?: string | null;
  durationDays?: number | null;
  targetWorkoutsPerWeek?: number;
};

/** Название, старт и длительность программы (не версия содержимого). */
export async function updateProgramMeta(
  db: SQLiteDatabase,
  programId: string,
  patch: ProgramMetaPatch,
): Promise<Program> {
  const current = await getProgram(db, programId);
  if (!current) {
    throw new Error('Программа не найдена.');
  }
  if (current.isArchived) {
    throw new Error('Архивную программу сначала восстановите.');
  }

  const name = patch.name !== undefined ? patch.name.trim() : current.name;
  if (name.length === 0) {
    throw new Error('Укажите название программы.');
  }

  let durationDays = current.durationDays;
  let cycleLengthWeeks = current.cycleLengthWeeks;
  if (patch.durationDays !== undefined) {
    durationDays = patch.durationDays;
    cycleLengthWeeks =
      patch.durationDays !== null ? Math.max(1, Math.ceil(patch.durationDays / 7)) : null;
  }

  return updateProgram(db, {
    ...current,
    name,
    startDate: patch.startDate !== undefined ? patch.startDate : current.startDate,
    durationDays,
    cycleLengthWeeks,
    targetWorkoutsPerWeek:
      patch.targetWorkoutsPerWeek !== undefined
        ? patch.targetWorkoutsPerWeek
        : current.targetWorkoutsPerWeek,
    updatedAt: nowIsoUtc(),
  });
}
