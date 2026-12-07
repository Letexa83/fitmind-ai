import type { SQLiteDatabase } from 'expo-sqlite';

import { getPlanningCycle } from '@/database/repositories/planning-cycles-repository';
import { getLatestPublishedProgramVersion } from '@/database/repositories/program-versions-repository';
import { getActiveProgram } from '@/database/repositories/programs-repository';
import {
  insertScheduledWorkout,
  listScheduledOccurrenceKeys,
} from '@/database/repositories/scheduled-workouts-repository';
import { listWorkoutTemplates } from '@/database/repositories/workout-templates-repository';
import { fixedScheduleOccurrenceKey } from '@/domain/schedule/occurrence-key';
import { scheduledWorkoutSchema } from '@/domain/schedule/schemas';
import { appendScheduleEvent } from '@/features/schedule/event-draft';
import {
  planFixedHorizonSlots,
  resolvePlanningHorizonDays,
  shouldGenerateFixedHorizon,
} from '@/features/schedule/horizon-plan';
import { isValidLocalDate } from '@/features/schedule/local-dates';
import { createId } from '@/utils/id';
import { nowIsoUtc, toLocalDateString } from '@/utils/datetime';

export type EnsureFixedHorizonResult = {
  created: number;
  cycleId: string | null;
};

/**
 * Дозаполняет недостающие PLANNED-слоты только для уже опубликованного
 * открытого цикла (CURRENT/PLANNED). Новый цикл НЕ создаёт.
 */
export async function ensureFixedHorizon(
  db: SQLiteDatabase,
  options: { today?: string; now?: string; cycleId?: string } = {},
): Promise<EnsureFixedHorizonResult> {
  const today = options.today ?? toLocalDateString();
  const now = options.now ?? nowIsoUtc();
  if (!isValidLocalDate(today)) {
    throw new Error('Дата горизонта задана неверно.');
  }

  const program = await getActiveProgram(db);
  if (!program || !shouldGenerateFixedHorizon(program)) {
    return { created: 0, cycleId: null };
  }

  const version = await getLatestPublishedProgramVersion(db, program.id);
  if (!version) {
    return { created: 0, cycleId: null };
  }

  if (!options.cycleId) {
    // Без явного cycleId обслуживаем только уже существующий открытый цикл.
    // Новый цикл при обслуживании не создаём.
    return { created: 0, cycleId: null };
  }

  const cycle = await getPlanningCycle(db, options.cycleId);
  if (!cycle || cycle.programId !== program.id) {
    return { created: 0, cycleId: null };
  }
  if (cycle.status !== 'CURRENT' && cycle.status !== 'PLANNED') {
    return { created: 0, cycleId: cycle.id };
  }

  const durationDays = cycle.durationDays;
  const templates = await listWorkoutTemplates(db, version.id);
  // Ключи — ВСЕ записи цикла (включая EXCLUDED), иначе генерация восстановит исключённое.
  const existingKeys = new Set(
    await listScheduledOccurrenceKeys(db, program.id, cycle.id),
  );
  const slots = planFixedHorizonSlots({
    programId: program.id,
    cycleId: cycle.id,
    today,
    startDate: cycle.startDate,
    durationDays,
    rollingHorizonDays: resolvePlanningHorizonDays(program),
    templates: templates.map((template) => ({
      id: template.id,
      logicalTemplateId: template.logicalTemplateId,
      programVersionId: template.programVersionId,
      name: template.name,
      weekdays: template.weekdays,
    })),
    existingOccurrenceKeys: existingKeys,
  });

  let created = 0;
  for (const slot of slots) {
    const occurrenceKey = fixedScheduleOccurrenceKey(
      program.id,
      cycle.id,
      slot.logicalTemplateId,
      slot.originalLocalDate,
    );
    const workout = scheduledWorkoutSchema.parse({
      id: createId(),
      programId: program.id,
      planningCycleId: cycle.id,
      programVersionId: slot.programVersionId,
      templateId: slot.templateId,
      logicalTemplateId: slot.logicalTemplateId,
      localDate: slot.originalLocalDate,
      originalLocalDate: slot.originalLocalDate,
      status: 'PLANNED',
      isRescheduled: false,
      origin: 'generated',
      sequenceIndex: null,
      scheduleOccurrenceKey: occurrenceKey,
      timezone: 'local',
      createdAt: now,
      updatedAt: now,
    });

    try {
      await insertScheduledWorkout(db, workout);
    } catch (error) {
      if (isDuplicateSlotError(error)) {
        continue;
      }
      throw error;
    }

    await appendScheduleEvent(db, {
      scheduledWorkoutId: workout.id,
      eventType: 'CREATED',
      source: 'system',
      now,
      toLocalDate: workout.localDate,
      toStatus: 'PLANNED',
      toLogicalTemplateId: workout.logicalTemplateId,
      toProgramVersionId: workout.programVersionId,
    });
    created += 1;
  }

  return { created, cycleId: cycle.id };
}

function isDuplicateSlotError(error: unknown): boolean {
  return error instanceof Error && error.message.includes('уже есть в календаре');
}
