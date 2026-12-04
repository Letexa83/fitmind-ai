import { toLocalDateString } from '@/utils/datetime';

const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const WEEKDAY_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'] as const;

export type WeekStart = 'monday' | 'sunday';

export function isValidLocalDate(value: string): boolean {
  const match = LOCAL_DATE.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function localDateToDate(localDate: string): Date {
  if (!isValidLocalDate(localDate)) {
    throw new Error('Дата должна быть в формате ГГГГ-ММ-ДД.');
  }
  const [year, month, day] = localDate.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addLocalDays(localDate: string, days: number): string {
  if (!Number.isInteger(days)) {
    throw new Error('Сдвиг даты должен быть целым числом дней.');
  }
  const date = localDateToDate(localDate);
  date.setDate(date.getDate() + days);
  return toLocalDateString(date);
}

export function weekdayOfLocalDate(localDate: string): number {
  return localDateToDate(localDate).getDay();
}

export function weekdayShortLabel(weekday: number): string {
  return WEEKDAY_SHORT[weekday] ?? String(weekday);
}

export function currentWeekBounds(
  today: string,
  weekStartsOn: WeekStart,
): { start: string; end: string } {
  const weekday = weekdayOfLocalDate(today);
  const offset = weekStartsOn === 'sunday' ? weekday : weekday === 0 ? 6 : weekday - 1;
  const start = addLocalDays(today, -offset);
  return { start, end: addLocalDays(start, 6) };
}

export function listWeekLocalDates(anchor: string, weekStartsOn: WeekStart): string[] {
  const { start } = currentWeekBounds(anchor, weekStartsOn);
  return Array.from({ length: 7 }, (_, index) => addLocalDays(start, index));
}

/** Первый день месяца для якоря ГГГГ-ММ-ДД. */
export function startOfMonth(localDate: string): string {
  const date = localDateToDate(localDate);
  return toLocalDateString(new Date(date.getFullYear(), date.getMonth(), 1));
}

/** Сдвиг якоря на целое число месяцев (день = 1). */
export function addLocalMonths(localDate: string, months: number): string {
  if (!Number.isInteger(months)) {
    throw new Error('Сдвиг месяца должен быть целым числом.');
  }
  const date = localDateToDate(localDate);
  return toLocalDateString(new Date(date.getFullYear(), date.getMonth() + months, 1));
}

/**
 * Сетка месяца: недели от начала первой недели месяца до конца последней.
 * Ячейки соседних месяцев тоже входят — удобно для календаря.
 */
export function listMonthGridLocalDates(anchor: string, weekStartsOn: WeekStart): string[] {
  const monthStart = startOfMonth(anchor);
  const monthDate = localDateToDate(monthStart);
  const lastDay = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate();
  const monthEnd = toLocalDateString(
    new Date(monthDate.getFullYear(), monthDate.getMonth(), lastDay),
  );
  const { start } = currentWeekBounds(monthStart, weekStartsOn);
  const { end } = currentWeekBounds(monthEnd, weekStartsOn);
  const dates: string[] = [];
  let cursor = start;
  while (cursor <= end) {
    dates.push(cursor);
    cursor = addLocalDays(cursor, 1);
  }
  return dates;
}

export function sameLocalMonth(left: string, right: string): boolean {
  return left.slice(0, 7) === right.slice(0, 7);
}
