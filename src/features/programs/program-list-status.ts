import { addLocalDays } from '@/features/schedule/local-dates';
import { resolvePlanningHorizonDays } from '@/features/schedule/horizon-plan';

export type ProgramListStatusKind = 'active' | 'finished' | 'inactive';

export type ProgramListStatusInput = {
  isActive: boolean;
  isArchived: boolean;
  startDate: string | null;
  durationDays?: number | null;
  cycleLengthWeeks?: number | null;
};

/**
 * Статус для цветной отметки в списке:
 * зелёный — активная, жёлтый — срок программы прошёл, красный — неактивная.
 */
export function resolveProgramListStatus(
  program: ProgramListStatusInput,
  today: string,
): ProgramListStatusKind {
  if (program.isActive) {
    return 'active';
  }

  const endDate = resolveProgramEndDate(program);
  if (endDate !== null && endDate < today) {
    return 'finished';
  }

  return 'inactive';
}

export function resolveProgramEndDate(program: ProgramListStatusInput): string | null {
  if (!program.startDate) {
    return null;
  }
  const horizonDays = resolvePlanningHorizonDays({
    durationDays: program.durationDays ?? null,
    cycleLengthWeeks: program.cycleLengthWeeks ?? null,
  });
  // Горизонт включает день старта: старт + (N - 1).
  return addLocalDays(program.startDate, Math.max(horizonDays, 1) - 1);
}

export const PROGRAM_LIST_STATUS_LABEL: Record<ProgramListStatusKind, string> = {
  active: 'активная',
  finished: 'завершена',
  inactive: 'неактивная',
};
