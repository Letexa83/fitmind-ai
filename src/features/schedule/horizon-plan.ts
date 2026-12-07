import { fixedScheduleOccurrenceKey } from '@/domain/schedule/occurrence-key';
import {
  enumerateFixedWorkoutDates,
  resolveProgramPeriod,
  resolveRollingWindow,
  type FixedTemplateWeekdays,
} from '@/features/schedule/program-period';
import { isValidLocalDate } from '@/features/schedule/local-dates';

/** Если длина цикла не задана, горизонт фиксированного графика — 4 недели. */
export const DEFAULT_PLANNING_HORIZON_DAYS = 28;

export type HorizonTemplate = {
  id: string;
  logicalTemplateId: string;
  programVersionId: string;
  name?: string;
  weekdays: readonly number[];
};

export type PlannedFixedSlot = {
  templateId: string;
  logicalTemplateId: string;
  programVersionId: string;
  originalLocalDate: string;
};

export function resolvePlanningHorizonDays(program: {
  durationDays?: number | null;
  cycleLengthWeeks: number | null;
}): number {
  if (
    program.durationDays !== null &&
    program.durationDays !== undefined &&
    Number.isInteger(program.durationDays) &&
    program.durationDays >= 1
  ) {
    return program.durationDays;
  }
  if (
    program.cycleLengthWeeks !== null &&
    Number.isInteger(program.cycleLengthWeeks) &&
    program.cycleLengthWeeks >= 1
  ) {
    return program.cycleLengthWeeks * 7;
  }
  return DEFAULT_PLANNING_HORIZON_DAYS;
}

export function shouldGenerateFixedHorizon(program: {
  scheduleMode: string;
  isActive: boolean;
  isArchived: boolean;
}): boolean {
  return program.isActive && !program.isArchived && program.scheduleMode === 'fixed_weekly';
}

/**
 * Слоты фиксированного графика для конечного или скользящего периода.
 * Для durationDays период = [startDate … startDate+duration−1].
 * Без durationDays — скользящее окно от max(today, startDate).
 * Ключ с cycleId; уже существующий ключ не предлагается снова.
 */
export function planFixedHorizonSlots(input: {
  programId: string;
  cycleId: string;
  today: string;
  startDate: string;
  durationDays: number | null;
  rollingHorizonDays?: number;
  templates: readonly HorizonTemplate[];
  existingOccurrenceKeys: ReadonlySet<string>;
}): PlannedFixedSlot[] {
  if (!isValidLocalDate(input.today) || !isValidLocalDate(input.startDate)) {
    return [];
  }

  const templateByLogical = new Map(
    input.templates.map((template) => [template.logicalTemplateId, template]),
  );
  const weekdaysInput: FixedTemplateWeekdays[] = input.templates.map((template) => ({
    logicalTemplateId: template.logicalTemplateId,
    name: template.name,
    weekdays: template.weekdays,
  }));

  const period =
    input.durationDays !== null && input.durationDays !== undefined && input.durationDays >= 1
      ? resolveProgramPeriod(input.startDate, input.durationDays)
      : resolveRollingWindow(
          input.today,
          input.startDate,
          input.rollingHorizonDays ?? DEFAULT_PLANNING_HORIZON_DAYS,
        );

  const enumerated = enumerateFixedWorkoutDates(period, weekdaysInput);
  const seen = new Set(input.existingOccurrenceKeys);
  const slots: PlannedFixedSlot[] = [];

  for (const item of enumerated) {
    const template = templateByLogical.get(item.logicalTemplateId);
    if (!template) {
      continue;
    }
    const key = fixedScheduleOccurrenceKey(
      input.programId,
      input.cycleId,
      item.logicalTemplateId,
      item.originalLocalDate,
    );
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    slots.push({
      templateId: template.id,
      logicalTemplateId: template.logicalTemplateId,
      programVersionId: template.programVersionId,
      originalLocalDate: item.originalLocalDate,
    });
  }

  return slots;
}
