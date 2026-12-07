import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getPlanningCycle,
  getNextCycleNumber,
  insertPlanningCycle,
  listPlanningCyclesByProgram,
  updatePlanningCycle,
} from '@/database/repositories/planning-cycles-repository';
import { getLatestPublishedProgramVersion } from '@/database/repositories/program-versions-repository';
import {
  getProgram,
  listPrograms,
  setActiveProgram,
  updateProgram,
} from '@/database/repositories/programs-repository';
import {
  insertScheduledWorkout,
  listActiveFutureWorkouts,
  listScheduledOccurrenceKeys,
  listScheduledWorkouts,
  listScheduledWorkoutsByCycle,
  updateScheduledWorkout,
} from '@/database/repositories/scheduled-workouts-repository';
import { listWorkoutTemplates } from '@/database/repositories/workout-templates-repository';
import type { PlanningApplyMode } from '@/domain/planning/constants';
import {
  serializeScheduleSnapshot,
  type PlanningCycle,
  type ScheduleSnapshot,
} from '@/domain/planning/schemas';
import type { Program } from '@/domain/programs/schemas';
import { fixedScheduleOccurrenceKey } from '@/domain/schedule/occurrence-key';
import { scheduledWorkoutSchema } from '@/domain/schedule/schemas';
import { appendScheduleEvent } from '@/features/schedule/event-draft';
import {
  planFixedHorizonSlots,
  resolvePlanningHorizonDays,
} from '@/features/schedule/horizon-plan';
import { addLocalDays } from '@/features/schedule/local-dates';
import {
  resolveProgramPeriod,
  summarizeFixedSchedule,
  type FixedScheduleSummary,
} from '@/features/schedule/program-period';
import {
  suggestNextCycleStartDate,
  type SuggestedCycleStart,
} from '@/features/schedule/suggest-cycle-start';
import { formatDisplayDate } from '@/utils/display-date';
import { createId } from '@/utils/id';
import { nowIsoUtc, toLocalDateString } from '@/utils/datetime';

/** Защита от повторного применения одного и того же fingerprint. */
const recentApplyFingerprints = new Map<string, number>();
const APPLY_DEDUP_MS = 4000;

export type CyclePlanPreview = {
  mode: PlanningApplyMode;
  programId: string;
  programName: string;
  versionNumber: number;
  suggested: SuggestedCycleStart;
  startDate: string;
  endDate: string | null;
  durationDays: number | null;
  firstWorkoutDate: string | null;
  lastWorkoutDate: string | null;
  totalWorkouts: number;
  countsByMonth: Record<string, number>;
  countsByDayName: Record<string, number>;
  preserveCount: number;
  addCount: number;
  excludeCount: number;
  conflictDates: string[];
  conflictsConfirmedRequired: boolean;
  /** Режим continue запрещён: дата начала ≤ последней действующей. */
  continueBlocked: boolean;
  continueBlockReason: string | null;
  minAllowedStartDate: string | null;
  summaryLines: string[];
  fingerprint: string;
  targetCycleId: string | null;
  createsNewCycle: boolean;
  terminatesCycleId: string | null;
};

export type ApplyCyclePlanInput = {
  programId: string;
  mode: PlanningApplyMode;
  startDate: string;
  durationDays: number | null;
  /** Подтверждение пересечений в режиме add. */
  confirmConflicts?: boolean;
  /** Ожидаемый fingerprint превью — иначе отказ. */
  expectedFingerprint: string;
  /** Для replace: существующий цикл, который правим без нового (опционально). */
  editExistingCycleId?: string | null;
  /** Для replace: завершить указанный цикл и создать новый. */
  terminateCycleId?: string | null;
};

export type ApplyCyclePlanResult = {
  cycle: PlanningCycle | null;
  createdCount: number;
  excludedCount: number;
  preservedCount: number;
  message: string;
};

export async function loadSuggestedCycleStart(
  db: SQLiteDatabase,
  today = toLocalDateString(),
): Promise<SuggestedCycleStart> {
  const workouts = await listActiveFutureWorkouts(db, '0001-01-01');
  const programs = new Map((await listPrograms(db, { includeArchived: true })).map((p) => [p.id, p]));
  const cycles = new Map<string, PlanningCycle>();
  for (const program of programs.values()) {
    for (const cycle of await listPlanningCyclesByProgram(db, program.id)) {
      cycles.set(cycle.id, cycle);
    }
  }

  return suggestNextCycleStartDate(
    today,
    workouts.map((workout) => {
      const cycle = cycles.get(workout.planningCycleId);
      return {
        localDate: workout.localDate,
        status: workout.status,
        programId: workout.programId,
        programName: programs.get(workout.programId)?.name,
        planningCycleId: workout.planningCycleId,
        cycleNumber: cycle?.cycleNumber ?? null,
        cycleEndDate: cycle?.endDate ?? null,
      };
    }),
  );
}

export async function previewCyclePlan(
  db: SQLiteDatabase,
  input: {
    programId: string;
    mode: PlanningApplyMode;
    startDate: string;
    durationDays: number | null;
    editExistingCycleId?: string | null;
    terminateCycleId?: string | null;
    today?: string;
  },
): Promise<CyclePlanPreview> {
  const today = input.today ?? toLocalDateString();
  const program = await requireProgram(db, input.programId);
  const version = await getLatestPublishedProgramVersion(db, program.id);
  if (!version) {
    throw new Error('Сначала опубликуйте программу.');
  }
  if (program.scheduleMode !== 'fixed_weekly') {
    throw new Error('Автоматическое заполнение календаря доступно только для графика по дням недели.');
  }

  const templates = await listWorkoutTemplates(db, version.id);
  if (templates.length === 0) {
    throw new Error('В опубликованной версии нет типов тренировок.');
  }

  const durationDays =
    input.durationDays ??
    resolvePlanningHorizonDays({
      durationDays: program.durationDays,
      cycleLengthWeeks: program.cycleLengthWeeks,
    });

  const period = resolveProgramPeriod(input.startDate, durationDays);
  const summary = summarizeFixedSchedule(
    period,
    templates.map((template) => ({
      logicalTemplateId: template.logicalTemplateId,
      name: template.name,
      weekdays: template.weekdays,
    })),
  );

  const countsByDayName: Record<string, number> = {};
  for (const template of templates) {
    const count = summary.countsByLogicalTemplate[template.logicalTemplateId] ?? 0;
    if (count > 0) {
      countsByDayName[template.name] = count;
    }
  }

  const suggested = await loadSuggestedCycleStart(db, today);
  const rangeWorkouts = await listScheduledWorkouts(db, {
    queryMode: 'WORKING',
    fromLocalDate: period.startDate,
    toLocalDate: period.endDate,
  });
  const activeFuture = await listActiveFutureWorkouts(db, '0001-01-01');
  const lastActiveDate =
    activeFuture.length > 0
      ? activeFuture.reduce(
          (max, workout) => (workout.localDate > max ? workout.localDate : max),
          activeFuture[0]!.localDate,
        )
      : null;
  const minAllowedStartDate =
    lastActiveDate !== null
      ? (() => {
          const next = addLocalDays(lastActiveDate, 1);
          return next < today ? today : next;
        })()
      : today;

  let createsNewCycle =
    input.mode === 'continue' ||
    input.mode === 'add' ||
    (input.mode === 'replace' && !input.editExistingCycleId);

  let targetCycleId: string | null = input.editExistingCycleId ?? null;
  let terminateCycleId: string | null =
    input.mode === 'replace' ? (input.terminateCycleId ?? null) : null;

  let preserveCount = 0;
  let excludeCount = 0;
  const conflictDates: string[] = [];
  let continueBlocked = false;
  let continueBlockReason: string | null = null;

  if (input.mode === 'continue') {
    if (input.startDate <= (lastActiveDate ?? '0001-01-01') && lastActiveDate !== null) {
      continueBlocked = true;
      continueBlockReason = `В режиме «Продолжить» дата начала не может быть раньше или равна последней действующей тренировке (${formatDisplayDate(lastActiveDate)}). Минимально: ${formatDisplayDate(minAllowedStartDate)}. Выберите «Заменить» или «Добавить», либо скорректируйте дату.`;
    }
  }

  if (input.mode === 'continue' || input.mode === 'add') {
    const occupied = new Set(
      rangeWorkouts
        .filter((workout) => workout.status === 'PLANNED' || workout.status === 'IN_PROGRESS')
        .map((workout) => workout.localDate),
    );
    for (const item of summary.workouts) {
      if (occupied.has(item.originalLocalDate)) {
        conflictDates.push(item.originalLocalDate);
      }
    }
    if (input.mode === 'continue' && conflictDates.length > 0) {
      continueBlocked = true;
      continueBlockReason =
        continueBlockReason ??
        `Режим «Продолжить» не допускает наложения с действующим планом (${conflictDates.length} пересечений). Исправьте дату или выберите «Заменить» / «Добавить».`;
    }
    preserveCount = rangeWorkouts.length;
  }

  if (input.mode === 'replace') {
    const fromDate = period.startDate;
    const candidates = await listScheduledWorkouts(db, {
      queryMode: 'ALL',
      fromLocalDate: fromDate,
      toLocalDate: '9999-12-31',
    });
    for (const workout of candidates) {
      if (workout.status === 'IN_PROGRESS' || workout.status === 'COMPLETED') {
        preserveCount += 1;
        continue;
      }
      if (workout.isRescheduled && workout.status === 'PLANNED') {
        preserveCount += 1;
        continue;
      }
      if (workout.status === 'PLANNED') {
        excludeCount += 1;
      }
    }
    if (input.editExistingCycleId) {
      targetCycleId = input.editExistingCycleId;
      createsNewCycle = false;
      terminateCycleId = null;
    }
  }

  const addCount = summary.totalCount;
  const fingerprint = [
    input.mode,
    program.id,
    version.id,
    input.startDate,
    String(durationDays),
    targetCycleId ?? '',
    terminateCycleId ?? '',
    String(addCount),
    String(excludeCount),
    conflictDates.join(','),
  ].join('|');

  const summaryLines = [
    `Программа: ${program.name}`,
    `Версия: ${version.versionNumber}`,
    `Период: ${formatDisplayDate(period.startDate)}${
      period.endDate ? ` — ${formatDisplayDate(period.endDate)}` : ''
    }`,
    `Всего тренировок в новом плане: ${summary.totalCount}`,
    summary.firstWorkoutDate
      ? `Первая тренировка: ${formatDisplayDate(summary.firstWorkoutDate)}`
      : 'В периоде нет назначений по расписанию.',
    summary.lastWorkoutDate
      ? `Последняя тренировка: ${formatDisplayDate(summary.lastWorkoutDate)}`
      : '',
  ].filter(Boolean);

  for (const [month, count] of Object.entries(summary.countsByMonth)) {
    summaryLines.push(`${month}: ${count} тренировок`);
  }

  if (conflictDates.length > 0) {
    summaryLines.push(
      `На выбранный период уже запланированы тренировки (${conflictDates.length} пересечений).`,
    );
  }
  if (continueBlockReason) {
    summaryLines.push(continueBlockReason);
  }

  return {
    mode: input.mode,
    programId: program.id,
    programName: program.name,
    versionNumber: version.versionNumber,
    suggested,
    startDate: period.startDate,
    endDate: period.endDate,
    durationDays,
    firstWorkoutDate: summary.firstWorkoutDate,
    lastWorkoutDate: summary.lastWorkoutDate,
    totalWorkouts: summary.totalCount,
    countsByMonth: summary.countsByMonth,
    countsByDayName,
    preserveCount,
    addCount,
    excludeCount,
    conflictDates: [...new Set(conflictDates)].sort(),
    conflictsConfirmedRequired: input.mode === 'add' && conflictDates.length > 0,
    continueBlocked,
    continueBlockReason,
    minAllowedStartDate,
    summaryLines,
    fingerprint,
    targetCycleId,
    createsNewCycle,
    terminatesCycleId: terminateCycleId,
  };
}

export async function applyCyclePlan(
  db: SQLiteDatabase,
  input: ApplyCyclePlanInput,
): Promise<ApplyCyclePlanResult> {
  const today = toLocalDateString();
  const dedupeKey = `${input.programId}|${input.expectedFingerprint}`;
  const lastApplyAt = recentApplyFingerprints.get(dedupeKey);
  if (lastApplyAt !== undefined && Date.now() - lastApplyAt < APPLY_DEDUP_MS) {
    throw new Error(
      'Эта публикация уже выполняется или только что применена. Подождите и обновите предварительный просмотр.',
    );
  }
  recentApplyFingerprints.set(dedupeKey, Date.now());

  const preview = await previewCyclePlan(db, {
    programId: input.programId,
    mode: input.mode,
    startDate: input.startDate,
    durationDays: input.durationDays,
    editExistingCycleId: input.editExistingCycleId,
    terminateCycleId: input.terminateCycleId,
    today,
  });

  if (preview.fingerprint !== input.expectedFingerprint) {
    throw new Error(
      'Календарь изменился после предварительного просмотра. Обновите сводку и подтвердите снова.',
    );
  }
  if (preview.continueBlocked) {
    throw new Error(preview.continueBlockReason ?? 'Режим «Продолжить» недоступен для выбранной даты.');
  }
  if (preview.conflictsConfirmedRequired && !input.confirmConflicts) {
    throw new Error('Подтвердите пересечения расписания перед добавлением.');
  }

  const program = await requireProgram(db, input.programId);
  const version = await getLatestPublishedProgramVersion(db, program.id);
  if (!version) {
    throw new Error('Сначала опубликуйте программу.');
  }
  const templates = await listWorkoutTemplates(db, version.id);
  const now = nowIsoUtc();
  const durationDays = preview.durationDays;
  if (durationDays === null) {
    throw new Error('Укажите продолжительность цикла в днях.');
  }
  const period = resolveProgramPeriod(preview.startDate, durationDays);

  let createdCount = 0;
  let excludedCount = 0;
  let preservedCount = preview.preserveCount;
  let cycle: PlanningCycle | null = null;

  await db.withTransactionAsync(async () => {
    // Повторная проверка инварианта continue внутри транзакции.
    if (input.mode === 'continue') {
      const liveActive = await listActiveFutureWorkouts(db, '0001-01-01');
      if (liveActive.length > 0) {
        const last = liveActive.reduce(
          (max, workout) => (workout.localDate > max ? workout.localDate : max),
          liveActive[0]!.localDate,
        );
        if (period.startDate <= last) {
          throw new Error(
            `Режим «Продолжить»: дата начала должна быть после ${formatDisplayDate(last)}.`,
          );
        }
      }
    }

    await updateProgram(db, {
      ...program,
      startDate: preview.startDate,
      durationDays,
      cycleLengthWeeks: Math.max(1, Math.ceil(durationDays / 7)),
      updatedAt: now,
    });

    if (input.mode === 'replace') {
      excludedCount = await excludeReplaceableFuture(db, {
        fromLocalDate: period.startDate,
        now,
        terminateCycleId: preview.terminatesCycleId,
      });
    }

    if (preview.terminatesCycleId) {
      const previous = await getPlanningCycle(db, preview.terminatesCycleId);
      if (previous) {
        await updatePlanningCycle(db, {
          ...previous,
          status: 'TERMINATED_EARLY',
          updatedAt: now,
          comment: previous.comment
            ? `${previous.comment}\nДосрочно прекращён при замене расписания.`
            : 'Досрочно прекращён при замене расписания.',
        });
      }
    }

    const snapshot = buildSnapshot(templates);
    if (preview.createsNewCycle) {
      const cycleNumber = await getNextCycleNumber(db, program.id);
      cycle = await insertPlanningCycle(db, {
        id: createId(),
        programId: program.id,
        sourceProgramVersionId: version.id,
        cycleNumber,
        startDate: period.startDate,
        endDate: period.endDate,
        durationDays,
        scheduleMode: program.scheduleMode,
        scheduleSnapshotJson: serializeScheduleSnapshot(snapshot),
        targetWorkoutsPerWeek: program.targetWorkoutsPerWeek,
        status: period.startDate <= today ? 'CURRENT' : 'PLANNED',
        isLegacy: false,
        publishedAt: now,
        comment: modeComment(input.mode),
        createdAt: now,
        updatedAt: now,
      });
    } else if (preview.targetCycleId) {
      const existing = await getPlanningCycle(db, preview.targetCycleId);
      if (!existing) {
        throw new Error('Редактируемый цикл не найден.');
      }
      cycle = await updatePlanningCycle(db, {
        ...existing,
        sourceProgramVersionId: version.id,
        startDate: period.startDate,
        endDate: period.endDate,
        durationDays,
        scheduleSnapshotJson: serializeScheduleSnapshot(snapshot),
        targetWorkoutsPerWeek: program.targetWorkoutsPerWeek,
        status: period.startDate <= today && (existing.endDate === null || existing.endDate >= today)
          ? 'CURRENT'
          : existing.status === 'CURRENT'
            ? 'CURRENT'
            : period.startDate > today
              ? 'PLANNED'
              : existing.status,
        publishedAt: existing.publishedAt ?? now,
        updatedAt: now,
      });
    }

    if (!cycle) {
      throw new Error('Не удалось определить тренировочный цикл.');
    }

    if (program.scheduleMode === 'fixed_weekly') {
      const existingKeys = new Set(
        await listScheduledOccurrenceKeys(db, program.id, cycle.id),
      );
      const slots = planFixedHorizonSlots({
        programId: program.id,
        cycleId: cycle.id,
        today,
        startDate: period.startDate,
        durationDays,
        templates: templates.map((template) => ({
          id: template.id,
          logicalTemplateId: template.logicalTemplateId,
          programVersionId: template.programVersionId,
          name: template.name,
          weekdays: template.weekdays,
        })),
        existingOccurrenceKeys: existingKeys,
      });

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
        await insertScheduledWorkout(db, workout);
        await appendScheduleEvent(db, {
          scheduledWorkoutId: workout.id,
          eventType: 'CREATED',
          source: 'user',
          now,
          toLocalDate: workout.localDate,
          toStatus: 'PLANNED',
          toLogicalTemplateId: workout.logicalTemplateId,
          toProgramVersionId: workout.programVersionId,
          comment: `Создано режимом «${input.mode}»`,
        });
        createdCount += 1;
      }
    }
  });

  return {
    cycle,
    createdCount,
    excludedCount,
    preservedCount,
    message: buildApplyMessage({
      mode: input.mode,
      createdCount,
      excludedCount,
      preservedCount,
      startDate: period.startDate,
      endDate: period.endDate,
      totalExpected: preview.totalWorkouts,
    }),
  };
}

async function excludeReplaceableFuture(
  db: SQLiteDatabase,
  input: { fromLocalDate: string; now: string; terminateCycleId: string | null },
): Promise<number> {
  const workouts = await listScheduledWorkouts(db, {
    queryMode: 'ALL',
    fromLocalDate: input.fromLocalDate,
    toLocalDate: '9999-12-31',
  });
  let excluded = 0;
  for (const workout of workouts) {
    if (workout.status === 'IN_PROGRESS' || workout.status === 'COMPLETED') {
      continue;
    }
    if (workout.status === 'CANCELLED' || workout.status === 'MISSED') {
      continue;
    }
    if (workout.status === 'PLANNED' && workout.isRescheduled) {
      continue;
    }
    if (workout.status !== 'PLANNED' && workout.status !== 'EXCLUDED_FROM_PLAN') {
      continue;
    }
    if (workout.status === 'EXCLUDED_FROM_PLAN') {
      continue;
    }
    const next = scheduledWorkoutSchema.parse({
      ...workout,
      status: 'EXCLUDED_FROM_PLAN',
      updatedAt: input.now,
    });
    await updateScheduledWorkout(db, next);
    await appendScheduleEvent(db, {
      scheduledWorkoutId: workout.id,
      eventType: 'EXCLUDED_FROM_PLAN',
      source: 'user',
      now: input.now,
      fromLocalDate: workout.localDate,
      toLocalDate: workout.localDate,
      fromStatus: workout.status,
      toStatus: 'EXCLUDED_FROM_PLAN',
      comment: 'Исключено при замене будущего плана',
    });
    excluded += 1;
  }
  void input.terminateCycleId;
  return excluded;
}

function buildSnapshot(
  templates: Awaited<ReturnType<typeof listWorkoutTemplates>>,
): ScheduleSnapshot {
  return {
    templates: templates.map((template) => ({
      logicalTemplateId: template.logicalTemplateId,
      name: template.name,
      weekdays: [...template.weekdays],
    })),
  };
}

function modeComment(mode: PlanningApplyMode): string {
  if (mode === 'continue') {
    return 'Цикл создан в режиме «Продолжить после плана».';
  }
  if (mode === 'replace') {
    return 'Цикл создан в режиме «Заменить будущий план».';
  }
  return 'Цикл создан в режиме «Добавить к расписанию».';
}

function buildApplyMessage(input: {
  mode: PlanningApplyMode;
  createdCount: number;
  excludedCount: number;
  preservedCount: number;
  startDate: string;
  endDate: string | null;
  totalExpected: number;
}): string {
  const modeLabel =
    input.mode === 'continue'
      ? 'продолжения'
      : input.mode === 'replace'
        ? 'замены'
        : 'добавления';
  const parts = [
    input.createdCount === input.totalExpected
      ? `Цикл успешно запланирован (${modeLabel}). Добавлено ${input.createdCount} ${workoutWord(input.createdCount)}.`
      : `Цикл запланирован (${modeLabel}). Добавлено ${input.createdCount} из ${input.totalExpected}.`,
  ];
  if (input.excludedCount > 0) {
    parts.push(`Из прежнего плана исключено: ${input.excludedCount}.`);
  }
  if (input.preservedCount > 0) {
    parts.push(`Сохранено событий: ${input.preservedCount}.`);
  }
  return parts.join(' ');
}

function workoutWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return 'тренировку';
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'тренировки';
  }
  return 'тренировок';
}

async function requireProgram(db: SQLiteDatabase, programId: string): Promise<Program> {
  const program = await getProgram(db, programId);
  if (!program) {
    throw new Error('Программа не найдена.');
  }
  return program;
}

/** Обновляет статусы циклов и при необходимости активную программу. */
export async function maintainPlanningCycles(
  db: SQLiteDatabase,
  today = toLocalDateString(),
): Promise<{ switchedProgramId: string | null }> {
  const now = nowIsoUtc();
  const programs = await listPrograms(db, { includeArchived: true });
  const overlappingCurrent: PlanningCycle[] = [];

  for (const program of programs) {
    const cycles = await listPlanningCyclesByProgram(db, program.id);
    for (const cycle of cycles) {
      if (cycle.status === 'TERMINATED_EARLY' || cycle.status === 'ADMIN_CANCELLED') {
        continue;
      }
      let nextStatus = cycle.status;
      if (cycle.endDate !== null && cycle.endDate < today) {
        nextStatus = 'COMPLETED_PERIOD';
      } else if (cycle.startDate <= today && (cycle.endDate === null || cycle.endDate >= today)) {
        nextStatus = 'CURRENT';
      } else if (cycle.startDate > today) {
        nextStatus = 'PLANNED';
      }
      if (nextStatus !== cycle.status) {
        await updatePlanningCycle(db, {
          ...cycle,
          status: nextStatus,
          updatedAt: now,
        });
      }
      if (nextStatus === 'CURRENT') {
        overlappingCurrent.push({ ...cycle, status: nextStatus });
      }
    }
  }

  if (overlappingCurrent.length === 0) {
    return { switchedProgramId: null };
  }

  const uniquePrograms = [...new Set(overlappingCurrent.map((cycle) => cycle.programId))];
  if (uniquePrograms.length > 1) {
    // Пересекающиеся циклы разных программ — не переключаем произвольно.
    return { switchedProgramId: null };
  }

  const targetProgramId = uniquePrograms[0]!;
  const active = programs.find((program) => program.isActive) ?? null;
  if (active?.id === targetProgramId) {
    return { switchedProgramId: null };
  }

  // Одна программа с текущим циклом и нет пересечений с другой — можно переключить.
  if (active) {
    const activeCycles = overlappingCurrent.filter((cycle) => cycle.programId === active.id);
    if (activeCycles.length > 0) {
      return { switchedProgramId: null };
    }
  }

  await setActiveProgram(db, targetProgramId, now);
  return { switchedProgramId: targetProgramId };
}

export async function buildFixedSummaryForProgram(
  db: SQLiteDatabase,
  programId: string,
  startDate: string,
  durationDays: number,
): Promise<FixedScheduleSummary> {
  const version = await getLatestPublishedProgramVersion(db, programId);
  if (!version) {
    throw new Error('Нет опубликованной версии.');
  }
  const templates = await listWorkoutTemplates(db, version.id);
  return summarizeFixedSchedule(
    resolveProgramPeriod(startDate, durationDays),
    templates.map((template) => ({
      logicalTemplateId: template.logicalTemplateId,
      name: template.name,
      weekdays: template.weekdays,
    })),
  );
}

void listScheduledWorkoutsByCycle;
