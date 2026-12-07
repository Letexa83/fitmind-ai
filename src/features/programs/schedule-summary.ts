import { weekdayShortLabel } from '@/features/schedule/local-dates';

export type TemplateWeekdayInput = {
  name: string;
  weekdays: readonly number[];
};

export type WeeklyScheduleCell = {
  weekday: number;
  shortLabel: string;
  templateNames: string[];
  compactLabel: string;
};

/**
 * Количество назначений на дни недели (не число шаблонов).
 * Несколько шаблонов в один день считаются отдельно.
 */
export function countWeeklyAssignments(templates: readonly TemplateWeekdayInput[]): number {
  let total = 0;
  for (const template of templates) {
    total += template.weekdays.length;
  }
  return total;
}

export function countWorkoutTypes(templates: readonly TemplateWeekdayInput[]): number {
  return templates.length;
}

/** Компактная сетка Пн–Вс по фактическим weekdays шаблонов. */
export function buildWeeklyScheduleGrid(
  templates: readonly TemplateWeekdayInput[],
  weekStartsOn: 'monday' | 'sunday' = 'monday',
): WeeklyScheduleCell[] {
  const order =
    weekStartsOn === 'monday' ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  return order.map((weekday) => {
    const names = templates
      .filter((template) => template.weekdays.includes(weekday))
      .map((template) => template.name);
    return {
      weekday,
      shortLabel: weekdayShortLabel(weekday),
      templateNames: names,
      compactLabel:
        names.length === 0
          ? 'отдых'
          : names.map((name) => compactTemplateName(name)).join(', '),
    };
  });
}

export function compactTemplateName(name: string): string {
  const trimmed = name.trim();
  const match = /^тренировка\s+([a-zа-яё0-9]+)$/i.exec(trimmed);
  if (match?.[1]) {
    return match[1].toUpperCase();
  }
  if (trimmed.length <= 12) {
    return trimmed;
  }
  return `${trimmed.slice(0, 10)}…`;
}

/** Стабильный цвет индикатора программы без фиолетового (он для ИИ/переноса). */
export function programAccentColor(programId: string): string {
  const accents = ['#2563EB', '#0EA5E9', '#14B8A6', '#22C55E', '#F59E0B', '#F97316', '#64748B'];
  let hash = 0;
  for (let index = 0; index < programId.length; index += 1) {
    hash = (hash * 31 + programId.charCodeAt(index)) >>> 0;
  }
  return accents[hash % accents.length]!;
}
