import type { ProgramScheduleMode } from '@/domain/programs/constants';

export function programVersionReadinessError(
  program: { scheduleMode: ProgramScheduleMode },
  templates: readonly { weekdays: readonly number[] }[],
): string | null {
  if (templates.length === 0) {
    return 'Нужен хотя бы один тренировочный день.';
  }
  if (
    program.scheduleMode === 'fixed_weekly' &&
    templates.some((template) => template.weekdays.length === 0)
  ) {
    return 'Для графика по дням недели укажите хотя бы один день у каждой тренировки.';
  }
  return null;
}
