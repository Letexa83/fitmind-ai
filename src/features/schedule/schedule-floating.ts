import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getActiveProgram,
  getProgram,
  updateProgram,
} from '@/database/repositories/programs-repository';
import {
  getLatestPublishedProgramVersion,
  getProgramVersionTree,
} from '@/database/repositories/program-versions-repository';
import {
  insertScheduledWorkout,
  listScheduledWorkouts,
} from '@/database/repositories/scheduled-workouts-repository';
import type { WorkoutTemplateWithItems } from '@/domain/programs/schemas';
import type { ScheduledWorkout } from '@/domain/schedule/schemas';
import { manualScheduleOccurrenceKey } from '@/domain/schedule/occurrence-key';
import { ensureOpenPlanningCycle } from '@/features/planning/ensure-open-cycle';
import { appendScheduleEvent } from '@/features/schedule/event-draft';
import { isValidLocalDate } from '@/features/schedule/local-dates';
import { nowIsoUtc } from '@/utils/datetime';
import { createId } from '@/utils/id';

export type ScheduleFloatingInput = {
  localDate: string;
  /** После постановки сдвинуть очередь на следующий день программы. */
  advanceSequence?: boolean;
  now?: string;
};

export type FloatingQueuePreview = {
  programId: string;
  programName: string;
  sequencePosition: number;
  templateName: string;
  templateCount: number;
};

/** Индекс дня очереди плавающего графика (циклически). */
export function floatingTemplateIndex(sequencePosition: number, templateCount: number): number {
  if (!Number.isInteger(sequencePosition) || sequencePosition < 0) {
    throw new Error('Позиция очереди должна быть целым числом от 0.');
  }
  if (!Number.isInteger(templateCount) || templateCount < 1) {
    throw new Error('В программе должен быть хотя бы один тренировочный день.');
  }
  return sequencePosition % templateCount;
}

function sortedTemplates(
  templates: readonly WorkoutTemplateWithItems[],
): WorkoutTemplateWithItems[] {
  return [...templates].sort((left, right) => left.sortOrder - right.sortOrder);
}

/** Что сейчас стоит следующим в плавающей очереди активной программы. */
export async function peekFloatingQueue(
  db: SQLiteDatabase,
): Promise<FloatingQueuePreview | null> {
  const program = await getActiveProgram(db);
  if (!program || program.scheduleMode !== 'floating' || program.isArchived) {
    return null;
  }
  const published = await getLatestPublishedProgramVersion(db, program.id);
  if (!published) {
    return null;
  }
  const tree = await getProgramVersionTree(db, published.id);
  if (!tree) {
    return null;
  }
  const templates = sortedTemplates(tree.templates);
  if (templates.length === 0) {
    return null;
  }
  const template = templates[floatingTemplateIndex(program.sequencePosition, templates.length)];
  if (!template) {
    return null;
  }
  return {
    programId: program.id,
    programName: program.name,
    sequencePosition: program.sequencePosition,
    templateName: template.name,
    templateCount: templates.length,
  };
}

/**
 * Ставит в календарь день текущей позиции плавающего графика.
 * Даты сами не создаются — только по действию пользователя.
 */
export async function scheduleFloatingWorkout(
  db: SQLiteDatabase,
  input: ScheduleFloatingInput,
): Promise<ScheduledWorkout> {
  if (!isValidLocalDate(input.localDate)) {
    throw new Error('Дата должна быть корректной календарной датой.');
  }

  const program = await getActiveProgram(db);
  if (!program) {
    throw new Error('Нет активной программы.');
  }
  if (program.scheduleMode !== 'floating') {
    throw new Error('Ручная постановка нужна для плавающего графика.');
  }
  if (program.isArchived) {
    throw new Error('Архивную программу планировать нельзя.');
  }

  const published = await getLatestPublishedProgramVersion(db, program.id);
  if (!published) {
    throw new Error('Опубликуйте программу перед планированием.');
  }

  const tree = await getProgramVersionTree(db, published.id);
  if (!tree) {
    throw new Error('Опубликованная версия программы не найдена.');
  }
  const templates = sortedTemplates(tree.templates);
  if (templates.length === 0) {
    throw new Error('В программе нет тренировочных дней.');
  }

  const template = templates[floatingTemplateIndex(program.sequencePosition, templates.length)];
  if (!template) {
    throw new Error('Не найден день очереди программы.');
  }

  const now = input.now ?? nowIsoUtc();
  const cycle = await ensureOpenPlanningCycle(db, program, { now });
  const id = createId();
  const workout = {
    id,
    programId: program.id,
    planningCycleId: cycle.id,
    programVersionId: published.id,
    templateId: template.id,
    logicalTemplateId: template.logicalTemplateId,
    localDate: input.localDate,
    originalLocalDate: input.localDate,
    status: 'PLANNED' as const,
    isRescheduled: false,
    origin: 'manual' as const,
    sequenceIndex: program.sequencePosition,
    scheduleOccurrenceKey: manualScheduleOccurrenceKey(id),
    timezone: 'local',
    createdAt: now,
    updatedAt: now,
  };

  await db.withTransactionAsync(async () => {
    await insertScheduledWorkout(db, workout);
    await appendScheduleEvent(db, {
      scheduledWorkoutId: id,
      eventType: 'CREATED',
      source: 'user',
      now,
      toLocalDate: input.localDate,
      toStatus: 'PLANNED',
      toLogicalTemplateId: template.logicalTemplateId,
      toProgramVersionId: published.id,
      toSequenceIndex: program.sequencePosition,
      comment: 'Ручное планирование плавающего графика',
    });

    if (input.advanceSequence) {
      const nextPosition = program.sequencePosition + 1;
      await updateProgram(db, {
        ...program,
        sequencePosition: nextPosition,
        updatedAt: now,
      });
      await appendScheduleEvent(db, {
        scheduledWorkoutId: id,
        eventType: 'SEQUENCE_ADVANCED',
        source: 'user',
        now,
        fromSequenceIndex: program.sequencePosition,
        toSequenceIndex: nextPosition,
        comment: 'Очередь сдвинута после ручного планирования',
      });
    }
  });

  return workout;
}

/** Сколько уже стоит тренировок на дату (для предупреждения о нагрузке). */
export async function countWorkoutsOnDate(
  db: SQLiteDatabase,
  localDate: string,
  programId?: string,
): Promise<number> {
  const rows = await listScheduledWorkouts(db, {
    queryMode: 'ACTIVE_FUTURE',
    fromLocalDate: localDate,
    toLocalDate: localDate,
    programId,
  });
  return rows.length;
}

/** Явный переход к следующему дню плавающей очереди без создания слота. */
export async function advanceFloatingQueue(
  db: SQLiteDatabase,
  programId: string,
  options: { now?: string } = {},
): Promise<number> {
  const program = await getProgram(db, programId);
  if (!program) {
    throw new Error('Программа не найдена.');
  }
  if (program.scheduleMode !== 'floating') {
    throw new Error('Очередь есть только у плавающего графика.');
  }
  if (program.sequencePosition >= 10000) {
    throw new Error('Очередь плавающего графика уже в конце.');
  }

  const now = options.now ?? nowIsoUtc();
  const nextPosition = program.sequencePosition + 1;
  await updateProgram(db, {
    ...program,
    sequencePosition: nextPosition,
    updatedAt: now,
  });
  return nextPosition;
}
