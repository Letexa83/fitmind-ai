import { fixedScheduleOccurrenceKey } from '@/domain/schedule/occurrence-key';
import { addLocalDays, isValidLocalDate, weekdayOfLocalDate } from '@/features/schedule/local-dates';

/** Если длина цикла не задана, горизонт фиксированного графика — 4 недели. */
export const DEFAULT_PLANNING_HORIZON_DAYS = 28;

export type HorizonTemplate = {
  id: string;
  logicalTemplateId: string;
  programVersionId: string;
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
 * Слоты фиксированного графика на горизонт вперёд.
 * Ключ, который уже есть (в том числе отменённый или пропущенный), не предлагается снова.
 * Дата в слоте — исходная, поэтому перенос не открывает старый день для новой генерации.
 */
export function planFixedHorizonSlots(input: {
  programId: string;
  today: string;
  horizonDays: number;
  startDate: string | null;
  templates: readonly HorizonTemplate[];
  existingOccurrenceKeys: ReadonlySet<string>;
}): PlannedFixedSlot[] {
  if (!isValidLocalDate(input.today) || !Number.isInteger(input.horizonDays) || input.horizonDays < 1) {
    return [];
  }
  if (input.startDate !== null && !isValidLocalDate(input.startDate)) {
    return [];
  }

  const seen = new Set(input.existingOccurrenceKeys);
  const slots: PlannedFixedSlot[] = [];

  for (let offset = 0; offset < input.horizonDays; offset += 1) {
    const originalLocalDate = addLocalDays(input.today, offset);
    if (input.startDate !== null && originalLocalDate < input.startDate) {
      continue;
    }
    const weekday = weekdayOfLocalDate(originalLocalDate);
    for (const template of input.templates) {
      if (!template.weekdays.includes(weekday)) {
        continue;
      }
      const key = fixedScheduleOccurrenceKey(
        input.programId,
        template.logicalTemplateId,
        originalLocalDate,
      );
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      slots.push({
        templateId: template.id,
        logicalTemplateId: template.logicalTemplateId,
        programVersionId: template.programVersionId,
        originalLocalDate,
      });
    }
  }

  return slots;
}
