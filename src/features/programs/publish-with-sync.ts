import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getDraftProgramVersion,
  getLatestPublishedProgramVersion,
  getProgramVersionTree,
  publishProgramVersion,
} from '@/database/repositories/program-versions-repository';
import { getProgram } from '@/database/repositories/programs-repository';
import {
  listScheduledWorkoutsByProgram,
  updateScheduledWorkout,
} from '@/database/repositories/scheduled-workouts-repository';
import type { ProgramVersion, ProgramVersionTree, WorkoutTemplateWithItems } from '@/domain/programs/schemas';
import type { ScheduledWorkout } from '@/domain/schedule/schemas';
import { appendScheduleEvent } from '@/features/schedule/event-draft';
import { ensureFixedHorizon } from '@/features/schedule/ensure-fixed-horizon';
import { programVersionReadinessError } from '@/features/programs/program-readiness';
import { describePlanParams } from '@/features/programs/describe-plan-params';
import { nowIsoUtc, toLocalDateString } from '@/utils/datetime';

export type PublishSyncMode =
  | 'all_future_from_today'
  | 'from_date'
  | 'selected_ids'
  | 'publish_only';

export type RemovedDayAction = 'exclude' | 'keep_old_version' | 'replace';

export type PublishSyncInput = {
  programId: string;
  mode: PublishSyncMode;
  fromLocalDate?: string;
  selectedWorkoutIds?: readonly string[];
  /** Для дней, которых нет в новой версии. */
  removedDayAction?: RemovedDayAction;
  /** logicalTemplateId → replacement logicalTemplateId при replace. */
  removedDayReplacements?: Record<string, string>;
  comment?: string | null;
};

export type PublishPreview = {
  currentVersionNumber: number | null;
  nextVersionNumber: number;
  changeSummary: string[];
  affectedTemplateCount: number;
  updatableWorkoutCount: number;
  removedLogicalDays: { logicalTemplateId: string; name: string; futureCount: number }[];
  updatableWorkouts: ScheduledWorkout[];
};

function summarizeItemChanges(
  previous: WorkoutTemplateWithItems | undefined,
  next: WorkoutTemplateWithItems,
): string[] {
  const lines: string[] = [];
  if (!previous) {
    lines.push(`Добавлен день «${next.name}» (${next.items.length} упр.)`);
    return lines;
  }
  if (previous.name !== next.name) {
    lines.push(`День «${previous.name}» → «${next.name}»`);
  }
  const prevByLogical = new Map(previous.items.map((item) => [item.logicalItemId, item]));
  const nextByLogical = new Map(next.items.map((item) => [item.logicalItemId, item]));
  for (const item of next.items) {
    const old = prevByLogical.get(item.logicalItemId);
    if (!old) {
      lines.push(`В «${next.name}»: + ${item.exerciseNameSnapshot}`);
      continue;
    }
    const oldSummary = describePlanParams(old.params);
    const newSummary = describePlanParams(item.params);
    if (
      old.exerciseId !== item.exerciseId ||
      old.equipmentId !== item.equipmentId ||
      oldSummary !== newSummary ||
      old.sortOrder !== item.sortOrder
    ) {
      lines.push(`В «${next.name}»: ${item.exerciseNameSnapshot} — ${newSummary}`);
    }
  }
  for (const item of previous.items) {
    if (!nextByLogical.has(item.logicalItemId)) {
      lines.push(`В «${next.name}»: − ${item.exerciseNameSnapshot}`);
    }
  }
  return lines;
}

export async function previewPublishSync(
  db: SQLiteDatabase,
  programId: string,
  mode: PublishSyncMode,
  fromLocalDate?: string,
): Promise<PublishPreview> {
  const program = await getProgram(db, programId);
  if (!program) {
    throw new Error('Программа не найдена.');
  }
  const draft = await getDraftProgramVersion(db, programId);
  if (!draft) {
    throw new Error('Нет черновика для публикации.');
  }
  const previous = await getLatestPublishedProgramVersion(db, programId);
  const draftTree = await getProgramVersionTree(db, draft.id);
  if (!draftTree) {
    throw new Error('Черновик программы не найден.');
  }
  const previousTree = previous ? await getProgramVersionTree(db, previous.id) : null;

  const changeSummary: string[] = [];
  if (!previousTree) {
    changeSummary.push('Первая публикация программы.');
  } else {
    const prevByLogical = new Map(
      previousTree.templates.map((template) => [template.logicalTemplateId, template]),
    );
    for (const template of draftTree.templates) {
      changeSummary.push(...summarizeItemChanges(prevByLogical.get(template.logicalTemplateId), template));
    }
    for (const template of previousTree.templates) {
      if (!draftTree.templates.some((row) => row.logicalTemplateId === template.logicalTemplateId)) {
        changeSummary.push(`Удалён день «${template.name}»`);
      }
    }
  }
  if (changeSummary.length === 0) {
    changeSummary.push('Существенных изменений состава не обнаружено.');
  }

  const today = toLocalDateString();
  const updatable = await selectUpdatableWorkouts(db, {
    programId,
    mode,
    fromLocalDate: fromLocalDate ?? today,
    selectedWorkoutIds: [],
    draftTree,
  });

  const draftLogical = new Set(draftTree.templates.map((row) => row.logicalTemplateId));
  const removedLogicalDays: PublishPreview['removedLogicalDays'] = [];
  if (previousTree) {
    for (const template of previousTree.templates) {
      if (draftLogical.has(template.logicalTemplateId)) {
        continue;
      }
      const futureCount = updatable.filter(
        (workout) => workout.logicalTemplateId === template.logicalTemplateId,
      ).length;
      removedLogicalDays.push({
        logicalTemplateId: template.logicalTemplateId,
        name: template.name,
        futureCount,
      });
    }
  }

  return {
    currentVersionNumber: previous?.versionNumber ?? null,
    nextVersionNumber: draft.versionNumber,
    changeSummary: changeSummary.slice(0, 12),
    affectedTemplateCount: draftTree.templates.length,
    updatableWorkoutCount: updatable.length,
    removedLogicalDays,
    updatableWorkouts: updatable,
  };
}

async function selectUpdatableWorkouts(
  db: SQLiteDatabase,
  input: {
    programId: string;
    mode: PublishSyncMode;
    fromLocalDate: string;
    selectedWorkoutIds: readonly string[];
    draftTree: ProgramVersionTree;
  },
): Promise<ScheduledWorkout[]> {
  if (input.mode === 'publish_only') {
    return [];
  }
  const all = await listScheduledWorkoutsByProgram(db, input.programId);
  const draftLogical = new Set(input.draftTree.templates.map((row) => row.logicalTemplateId));
  return all.filter((workout) => {
    if (workout.status !== 'PLANNED') {
      return false;
    }
    if (input.mode === 'selected_ids') {
      return input.selectedWorkoutIds.includes(workout.id);
    }
    if (workout.localDate < input.fromLocalDate) {
      return false;
    }
    // Дни, которых нет в новой версии, тоже попадают в выборку — ими занимается removedDayAction.
    return draftLogical.has(workout.logicalTemplateId) || !draftLogical.has(workout.logicalTemplateId);
  });
}

/**
 * Публикует черновик и по подтверждению обновляет будущие слоты на новую версию.
 */
export async function publishProgramWithCalendarSync(
  db: SQLiteDatabase,
  input: PublishSyncInput,
): Promise<{ published: ProgramVersion; updatedCount: number; excludedCount: number }> {
  const program = await getProgram(db, input.programId);
  if (!program) {
    throw new Error('Программа не найдена.');
  }
  const draft = await getDraftProgramVersion(db, input.programId);
  if (!draft) {
    throw new Error('Нет черновика для публикации.');
  }
  const draftTree = await getProgramVersionTree(db, draft.id);
  if (!draftTree) {
    throw new Error('Черновик программы не найден.');
  }
  const readiness = programVersionReadinessError(program, draftTree.templates);
  if (readiness) {
    throw new Error(readiness);
  }

  const today = toLocalDateString();
  const fromDate =
    input.mode === 'from_date' ? (input.fromLocalDate ?? today) : today;
  const previous = await getLatestPublishedProgramVersion(db, input.programId);
  const previewWorkouts = await selectUpdatableWorkouts(db, {
    programId: input.programId,
    mode: input.mode,
    fromLocalDate: fromDate,
    selectedWorkoutIds: input.selectedWorkoutIds ?? [],
    draftTree,
  });

  const now = nowIsoUtc();
  let updatedCount = 0;
  let excludedCount = 0;
  let published!: ProgramVersion;

  const templateByLogical = new Map(
    draftTree.templates.map((template) => [template.logicalTemplateId, template]),
  );

  await db.withTransactionAsync(async () => {
    published = await publishProgramVersion(db, draft.id, now);

    if (input.mode !== 'publish_only') {
      for (const workout of previewWorkouts) {
        const nextTemplate = templateByLogical.get(workout.logicalTemplateId);
        if (!nextTemplate) {
          const action = input.removedDayAction ?? 'exclude';
          if (action === 'keep_old_version') {
            continue;
          }
          if (action === 'replace') {
            const replacementId = input.removedDayReplacements?.[workout.logicalTemplateId];
            const replacement = replacementId ? templateByLogical.get(replacementId) : undefined;
            if (!replacement) {
              throw new Error('Не выбран день для замены удалённого тренировочного дня.');
            }
            await updateScheduledWorkout(db, {
              ...workout,
              programVersionId: published.id,
              templateId: replacement.id,
              logicalTemplateId: replacement.logicalTemplateId,
              updatedAt: now,
            });
            await appendScheduleEvent(db, {
              scheduledWorkoutId: workout.id,
              eventType: 'PROGRAM_VERSION_UPDATED',
              source: 'user',
              now,
              fromProgramVersionId: workout.programVersionId,
              toProgramVersionId: published.id,
              fromLogicalTemplateId: workout.logicalTemplateId,
              toLogicalTemplateId: replacement.logicalTemplateId,
              fromLocalDate: workout.localDate,
              toLocalDate: workout.localDate,
              fromStatus: workout.status,
              toStatus: workout.status,
              comment: input.comment ?? 'Замена удалённого дня программы',
            });
            updatedCount += 1;
            continue;
          }

          await updateScheduledWorkout(db, {
            ...workout,
            status: 'EXCLUDED_FROM_PLAN',
            updatedAt: now,
          });
          await appendScheduleEvent(db, {
            scheduledWorkoutId: workout.id,
            eventType: 'EXCLUDED_FROM_PLAN',
            source: 'user',
            now,
            fromStatus: 'PLANNED',
            toStatus: 'EXCLUDED_FROM_PLAN',
            fromLocalDate: workout.localDate,
            toLocalDate: workout.localDate,
            fromProgramVersionId: workout.programVersionId,
            comment: 'День удалён из новой версии программы',
          });
          excludedCount += 1;
          continue;
        }

        if (
          workout.programVersionId === published.id &&
          workout.templateId === nextTemplate.id
        ) {
          continue;
        }

        await updateScheduledWorkout(db, {
          ...workout,
          programVersionId: published.id,
          templateId: nextTemplate.id,
          logicalTemplateId: nextTemplate.logicalTemplateId,
          updatedAt: now,
        });
        await appendScheduleEvent(db, {
          scheduledWorkoutId: workout.id,
          eventType: 'PROGRAM_VERSION_UPDATED',
          source: 'user',
          now,
          fromProgramVersionId: workout.programVersionId,
          toProgramVersionId: published.id,
          fromLogicalTemplateId: workout.logicalTemplateId,
          toLogicalTemplateId: nextTemplate.logicalTemplateId,
          fromLocalDate: workout.localDate,
          toLocalDate: workout.localDate,
          fromStatus: workout.status,
          toStatus: workout.status,
          comment: input.comment ?? 'Обновление до новой версии программы',
        });
        updatedCount += 1;
      }
    }
  });

  if (program.isActive) {
    await ensureFixedHorizon(db);
  }

  // previous used only for clarity in callers
  void previous;

  return { published, updatedCount, excludedCount };
}
