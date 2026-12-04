import type { SQLiteDatabase } from 'expo-sqlite';

import {
  deleteDraftProgramVersion,
  getDraftProgramVersion,
  getLatestPublishedProgramVersion,
  getProgramVersionTree,
  insertDraftProgramVersion,
  listProgramVersions,
} from '@/database/repositories/program-versions-repository';
import {
  getProgram,
  insertProgram,
  setProgramArchived,
  updateProgram,
} from '@/database/repositories/programs-repository';
import {
  deleteScheduledWorkout,
  listScheduledWorkoutsByProgram,
  updateScheduledWorkout,
} from '@/database/repositories/scheduled-workouts-repository';
import { insertWorkoutTemplate } from '@/database/repositories/workout-templates-repository';
import { insertWorkoutTemplateItem } from '@/database/repositories/workout-template-items-repository';
import type { Program, ProgramVersion } from '@/domain/programs/schemas';
import { appendScheduleEvent } from '@/features/schedule/event-draft';
import { ensureFixedHorizon } from '@/features/schedule/ensure-fixed-horizon';
import { formatDisplayDate } from '@/utils/display-date';
import { createId } from '@/utils/id';
import { nowIsoUtc, toLocalDateString } from '@/utils/datetime';

const SIGNIFICANT_EVENTS = new Set([
  'CANCELLED',
  'MISSED',
  'RESCHEDULED',
  'RESTORED',
  'REASON_UPDATED',
  'STARTED',
  'COMPLETED',
]);

export async function discardProgramDraft(
  db: SQLiteDatabase,
  programId: string,
): Promise<void> {
  const draft = await getDraftProgramVersion(db, programId);
  if (!draft) {
    throw new Error('Неопубликованных изменений нет.');
  }
  await deleteDraftProgramVersion(db, draft.id);
}

export async function deactivateProgram(
  db: SQLiteDatabase,
  programId: string,
): Promise<void> {
  const program = await getProgram(db, programId);
  if (!program) {
    throw new Error('Программа не найдена.');
  }
  if (!program.isActive) {
    return;
  }
  const now = nowIsoUtc();
  await db.runAsync(
    'UPDATE programs SET is_active = 0, updated_at = ? WHERE id = ?',
    now,
    programId,
  );
}

export async function excludeFuturePlannedWorkouts(
  db: SQLiteDatabase,
  programId: string,
  eventType: 'PROGRAM_UNPUBLISHED' | 'PROGRAM_ARCHIVED' | 'EXCLUDED_FROM_PLAN' | 'SCHEDULE_REGENERATED',
  comment: string,
): Promise<number> {
  const today = toLocalDateString();
  const now = nowIsoUtc();
  const workouts = await listScheduledWorkoutsByProgram(db, programId);
  let count = 0;
  for (const workout of workouts) {
    if (workout.status !== 'PLANNED' || workout.localDate < today) {
      continue;
    }
    await updateScheduledWorkout(db, {
      ...workout,
      status: 'EXCLUDED_FROM_PLAN',
      updatedAt: now,
    });
    await appendScheduleEvent(db, {
      scheduledWorkoutId: workout.id,
      eventType,
      source: 'user',
      now,
      fromStatus: 'PLANNED',
      toStatus: 'EXCLUDED_FROM_PLAN',
      fromLocalDate: workout.localDate,
      toLocalDate: workout.localDate,
      comment,
    });
    count += 1;
  }
  return count;
}

/**
 * Удаляет будущие слоты «исключено из плана», чтобы автогенерация снова
 * могла занять те же ключи дат (после снятия с публикации / архива).
 */
export async function deleteFutureExcludedWorkouts(
  db: SQLiteDatabase,
  programId: string,
  fromLocalDate: string = toLocalDateString(),
): Promise<number> {
  const workouts = await listScheduledWorkoutsByProgram(db, programId);
  let count = 0;
  for (const workout of workouts) {
    if (workout.status !== 'EXCLUDED_FROM_PLAN' || workout.localDate < fromLocalDate) {
      continue;
    }
    await deleteScheduledWorkout(db, workout.id);
    count += 1;
  }
  return count;
}

/**
 * Для уже активной программы: убрать будущие «Искл.» и заново заполнить горизонт.
 * Нужно, если снятие с публикации оставило исключения, а затем программу снова включили
 * старой версией приложения без очистки ключей.
 */
export async function restoreActiveProgramCalendar(
  db: SQLiteDatabase,
  programId: string,
): Promise<{ clearedExcluded: number; created: number; message: string }> {
  const program = await getProgram(db, programId);
  if (!program) {
    throw new Error('Программа не найдена.');
  }
  if (!program.isActive) {
    throw new Error('Сначала сделайте программу активной — или откройте «Перепланировать календарь».');
  }
  if (program.scheduleMode !== 'fixed_weekly') {
    return {
      clearedExcluded: 0,
      created: 0,
      message:
        'Для плавающего графика даты назначаются вручную. «Искл.» после снятия с публикации уберите через перепланирование или новые назначения.',
    };
  }

  const clearedExcluded = await deleteFutureExcludedWorkouts(db, programId);
  const created = (await ensureFixedHorizon(db)).created;
  const parts = ['Календарь восстановлен.'];
  if (clearedExcluded > 0) {
    parts.push(`Снято исключений: ${clearedExcluded}.`);
  }
  if (created > 0) {
    parts.push(`Добавлено тренировок: ${created}.`);
  } else if (clearedExcluded === 0) {
    parts.push('Новых слотов не потребовалось.');
  } else {
    parts.push(
      'Новых тренировок пока нет — проверьте дату старта и дни недели или откройте «Перепланировать календарь».',
    );
  }
  return { clearedExcluded, created, message: parts.join(' ') };
}

export async function unpublishProgram(
  db: SQLiteDatabase,
  programId: string,
  options: { excludeFuture: boolean } = { excludeFuture: true },
): Promise<{ excludedCount: number }> {
  const program = await getProgram(db, programId);
  if (!program) {
    throw new Error('Программа не найдена.');
  }
  const published = await getLatestPublishedProgramVersion(db, programId);
  if (!published) {
    throw new Error('У программы нет опубликованной версии.');
  }

  let excludedCount = 0;
  await db.withTransactionAsync(async () => {
    await deactivateProgram(db, programId);
    if (options.excludeFuture) {
      excludedCount = await excludeFuturePlannedWorkouts(
        db,
        programId,
        'PROGRAM_UNPUBLISHED',
        'Снятие программы с публикации',
      );
    }
  });
  return { excludedCount };
}

export async function archiveProgram(
  db: SQLiteDatabase,
  programId: string,
  options: { excludeFuture: boolean } = { excludeFuture: true },
): Promise<{ excludedCount: number }> {
  const now = nowIsoUtc();
  let excludedCount = 0;
  await db.withTransactionAsync(async () => {
    await setProgramArchived(db, programId, true, now);
    if (options.excludeFuture) {
      excludedCount = await excludeFuturePlannedWorkouts(
        db,
        programId,
        'PROGRAM_ARCHIVED',
        'Архивирование программы',
      );
    }
  });
  return { excludedCount };
}

export async function restoreProgramFromArchive(
  db: SQLiteDatabase,
  programId: string,
): Promise<void> {
  await setProgramArchived(db, programId, false, nowIsoUtc());
}

export type ProgramHistoryAssessment = {
  canDelete: boolean;
  versionCount: number;
  scheduledCount: number;
  significantHistory: boolean;
  reasons: string[];
};

export async function assessProgramDeletion(
  db: SQLiteDatabase,
  programId: string,
): Promise<ProgramHistoryAssessment> {
  const versions = await listProgramVersions(db, programId);
  const workouts = await listScheduledWorkoutsByProgram(db, programId);
  const reasons: string[] = [];
  let significantHistory = false;

  for (const workout of workouts) {
    if (workout.isRescheduled) {
      significantHistory = true;
      reasons.push('Есть перенесённые тренировки.');
      break;
    }
    if (workout.status === 'CANCELLED' || workout.status === 'MISSED') {
      significantHistory = true;
      reasons.push('Есть отменённые или пропущенные тренировки.');
      break;
    }
    if (workout.status === 'COMPLETED' || workout.status === 'IN_PROGRESS') {
      significantHistory = true;
      reasons.push('Есть фактические или начатые тренировки.');
      break;
    }
  }

  if (!significantHistory) {
    const eventRow = await db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) AS count
       FROM workout_schedule_events e
       JOIN scheduled_workouts w ON w.id = e.scheduled_workout_id
       WHERE w.program_id = ?
         AND e.event_type IN ('CANCELLED','MARKED_MISSED','RESCHEDULED','RESTORED','REASON_UPDATED','STARTED','COMPLETED')`,
      programId,
    );
    if ((eventRow?.count ?? 0) > 0) {
      significantHistory = true;
      reasons.push('Есть значимые события истории календаря.');
    }
  }

  if (significantHistory && reasons.length === 0) {
    reasons.push('Обнаружена значимая история.');
  }

  return {
    canDelete: !significantHistory,
    versionCount: versions.length,
    scheduledCount: workouts.length,
    significantHistory,
    reasons,
  };
}

export async function deleteProgramCompletely(
  db: SQLiteDatabase,
  programId: string,
): Promise<void> {
  const assessment = await assessProgramDeletion(db, programId);
  if (!assessment.canDelete) {
    throw new Error(
      'Полное удаление недоступно: сохраните историю через архивирование. ' +
        assessment.reasons.join(' '),
    );
  }

  const workouts = await listScheduledWorkoutsByProgram(db, programId);
  await db.withTransactionAsync(async () => {
    for (const workout of workouts) {
      await deleteScheduledWorkout(db, workout.id);
    }
    // Удаление версий каскадом удалит templates/items (ON DELETE CASCADE).
    await db.runAsync('DELETE FROM program_versions WHERE program_id = ?', programId);
    await db.runAsync('DELETE FROM programs WHERE id = ?', programId);
  });
}

/**
 * Независимая копия программы как новый неактивный черновик.
 * Новые logical id; без календаря и истории версий исходника.
 */
export async function duplicateProgram(
  db: SQLiteDatabase,
  programId: string,
): Promise<{ program: Program; draft: ProgramVersion }> {
  const source = await getProgram(db, programId);
  if (!source) {
    throw new Error('Программа не найдена.');
  }

  const published = await getLatestPublishedProgramVersion(db, programId);
  const draftSource = await getDraftProgramVersion(db, programId);
  const sourceVersionId = draftSource?.id ?? published?.id;
  if (!sourceVersionId) {
    throw new Error('Нечего копировать: нет черновика и опубликованной версии.');
  }
  const tree = await getProgramVersionTree(db, sourceVersionId);
  if (!tree) {
    throw new Error('Содержимое программы не найдено.');
  }

  const now = nowIsoUtc();
  const newProgramId = createId();
  const draftId = createId();

  const program = await insertProgram(db, {
    id: newProgramId,
    name: `${source.name} Копия`.slice(0, 200),
    description: source.description,
    goal: source.goal,
    startDate: null,
    cycleLengthWeeks: source.cycleLengthWeeks,
    durationDays: source.durationDays,
    scheduleMode: source.scheduleMode,
    targetWorkoutsPerWeek: source.targetWorkoutsPerWeek,
    sequencePosition: 0,
    isActive: false,
    isArchived: false,
    createdAt: now,
    updatedAt: now,
  });

  const draft = await insertDraftProgramVersion(db, {
    id: draftId,
    programId: newProgramId,
    versionNumber: 1,
    status: 'draft',
    source: 'manual',
    comment: 'Копия программы',
    changeReason: null,
    createdAt: now,
    publishedAt: null,
  });

  for (const template of tree.templates) {
    const newLogicalTemplateId = createId();
    const templateId = createId();
    const { items, ...templateRow } = template;
    await insertWorkoutTemplate(db, {
      ...templateRow,
      id: templateId,
      programVersionId: draft.id,
      logicalTemplateId: newLogicalTemplateId,
      createdAt: now,
      updatedAt: now,
    });
    for (const item of items) {
      await insertWorkoutTemplateItem(
        db,
        {
          ...item,
          id: createId(),
          templateId,
          logicalItemId: createId(),
          createdAt: now,
          updatedAt: now,
        },
        { preserveSnapshot: true },
      );
    }
  }

  return { program, draft };
}

export type RescheduleCalendarInput = {
  programId: string;
  startDate: string | null;
  durationDays: number | null;
  targetWorkoutsPerWeek: number;
  scheduleMode: Program['scheduleMode'];
  sequencePosition?: number;
  /** Если true — убрать будущие технические слоты и заново сгенерировать для fixed. */
  regenerate: boolean;
  preserveManualReschedules?: boolean;
};

export type RescheduleCalendarResult = {
  removedCount: number;
  preservedCount: number;
  createdCount: number;
  /** Готовое сообщение для пользователя на русском. */
  message: string;
};

/**
 * Перепланирование: параметры программы обновляются, будущие технические слоты
 * удаляются (чтобы освободить ключи occurrence), затем для активной fixed-программы
 * заново строится горизонт. Ручные переносы по умолчанию сохраняются.
 */
export async function rescheduleProgramCalendar(
  db: SQLiteDatabase,
  input: RescheduleCalendarInput,
): Promise<RescheduleCalendarResult> {
  const program = await getProgram(db, input.programId);
  if (!program) {
    throw new Error('Программа не найдена.');
  }
  const published = await getLatestPublishedProgramVersion(db, input.programId);
  if (!published) {
    throw new Error('Сначала опубликуйте программу.');
  }

  const now = nowIsoUtc();
  let removedCount = 0;
  let preservedCount = 0;

  await db.withTransactionAsync(async () => {
    await updateProgram(db, {
      ...program,
      startDate: input.startDate,
      durationDays: input.durationDays,
      cycleLengthWeeks:
        input.durationDays !== null
          ? Math.max(1, Math.ceil(input.durationDays / 7))
          : program.cycleLengthWeeks,
      targetWorkoutsPerWeek: input.targetWorkoutsPerWeek,
      scheduleMode: input.scheduleMode,
      sequencePosition: input.sequencePosition ?? program.sequencePosition,
      updatedAt: now,
    });

    if (input.regenerate) {
      const today = toLocalDateString();
      const workouts = await listScheduledWorkoutsByProgram(db, input.programId);
      for (const workout of workouts) {
        if (workout.localDate < today) {
          continue;
        }
        // Историю отмен/пропусков не трогаем.
        if (workout.status === 'CANCELLED' || workout.status === 'MISSED') {
          continue;
        }
        if (workout.status === 'IN_PROGRESS' || workout.status === 'COMPLETED') {
          continue;
        }

        if (
          workout.status === 'PLANNED' &&
          input.preserveManualReschedules !== false &&
          workout.isRescheduled
        ) {
          await appendScheduleEvent(db, {
            scheduledWorkoutId: workout.id,
            eventType: 'SCHEDULE_REGENERATED',
            source: 'user',
            now,
            fromLocalDate: workout.localDate,
            toLocalDate: workout.localDate,
            fromStatus: workout.status,
            toStatus: workout.status,
            comment: 'Перепланирование: ручной перенос сохранён',
          });
          preservedCount += 1;
          continue;
        }

        // PLANNED и EXCLUDED_FROM_PLAN без значимой истории: удаляем, чтобы
        // автогенерация могла снова занять тот же ключ даты.
        if (workout.status === 'PLANNED' || workout.status === 'EXCLUDED_FROM_PLAN') {
          await deleteScheduledWorkout(db, workout.id);
          removedCount += 1;
        }
      }
    }
  });

  const active = await getProgram(db, input.programId);
  let createdCount = 0;
  if (active?.isActive && active.scheduleMode === 'fixed_weekly') {
    const horizon = await ensureFixedHorizon(db);
    createdCount = horizon.created;
  }

  return {
    removedCount,
    preservedCount,
    createdCount,
    message: buildRescheduleMessage({
      scheduleMode: active?.scheduleMode ?? input.scheduleMode,
      startDate: input.startDate,
      durationDays: input.durationDays,
      removedCount,
      preservedCount,
      createdCount,
      isActive: active?.isActive === true,
    }),
  };
}

function buildRescheduleMessage(input: {
  scheduleMode: Program['scheduleMode'];
  startDate: string | null;
  durationDays: number | null;
  removedCount: number;
  preservedCount: number;
  createdCount: number;
  isActive: boolean;
}): string {
  if (input.scheduleMode === 'floating') {
    return 'Параметры сохранены. Для плавающего графика назначьте даты тренировок вручную на экране «Сегодня» или в календаре.';
  }
  if (!input.isActive) {
    return 'Параметры сохранены. Сделайте программу активной — тогда календарь заполнится автоматически.';
  }
  if (input.createdCount > 0) {
    const parts = [
      `Календарь обновлён: запланировано ${input.createdCount} тренировок.`,
    ];
    if (input.durationDays) {
      parts.push(`Горизонт планирования: ${input.durationDays} дн.`);
    }
    if (input.preservedCount > 0) {
      parts.push(`Сохранены ваши переносы: ${input.preservedCount}.`);
    }
    if (input.startDate) {
      parts.push(`Учитывается дата старта ${formatDisplayDate(input.startDate)}.`);
    }
    return parts.join(' ');
  }
  if (input.startDate) {
    return `Параметры сохранены. Тренировки появятся с даты старта ${formatDisplayDate(input.startDate)} — до этой даты слоты не создаются.`;
  }
  return 'Параметры сохранены. На выбранные дни недели в ближайшем периоде тренировок пока нет — проверьте дни в редакторе программы.';
}

void SIGNIFICANT_EVENTS;
