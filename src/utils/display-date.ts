/**
 * Пользовательский формат дат: ДД-ММ-ГГГГ.
 * Внутреннее хранение остаётся YYYY-MM-DD и ISO 8601 UTC.
 * Разбор строк без new Date(string) — только явные числа и проверка календаря.
 */

const STORAGE_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DISPLAY_DATE = /^(\d{2})-(\d{2})-(\d{4})$/;
const DISPLAY_TIME = /^(\d{2}):(\d{2})$/;

const WEEKDAY_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'] as const;

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  if ([4, 6, 9, 11].includes(month)) {
    return 30;
  }
  return 31;
}

function assertCalendarDay(year: number, month: number, day: number): void {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    throw new Error('Год должен быть от 1900 до 2100.');
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error('Месяц должен быть от 01 до 12.');
  }
  const maxDay = daysInMonth(year, month);
  if (!Number.isInteger(day) || day < 1 || day > maxDay) {
    throw new Error(`В этом месяце нет дня ${String(day).padStart(2, '0')}.`);
  }
}

/** Проверка календарной даты YYYY-MM-DD без смещения часовых поясов. */
export function isValidStorageDate(value: string): boolean {
  const match = STORAGE_DATE.exec(value);
  if (!match) {
    return false;
  }
  try {
    assertCalendarDay(Number(match[1]), Number(match[2]), Number(match[3]));
    return true;
  } catch {
    return false;
  }
}

export function formatDisplayDate(storageDate: string): string {
  const match = STORAGE_DATE.exec(storageDate);
  if (!match) {
    throw new Error('Дата должна быть в формате ГГГГ-ММ-ДД.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  assertCalendarDay(year, month, day);
  return `${match[3]}-${match[2]}-${match[1]}`;
}

/**
 * Разбор пользовательской даты ДД-ММ-ГГГГ → YYYY-MM-DD.
 * Не использует new Date(string).
 */
export function parseDisplayDate(displayDate: string): string {
  const trimmed = displayDate.trim();
  const match = DISPLAY_DATE.exec(trimmed);
  if (!match) {
    throw new Error('Дата в формате ДД-ММ-ГГГГ, например 04-12-2026.');
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  assertCalendarDay(year, month, day);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function tryParseDisplayDate(displayDate: string): string | null {
  try {
    return parseDisplayDate(displayDate);
  } catch {
    return null;
  }
}

/** Локальная календарная Date из YYYY-MM-DD без UTC-сдвига. */
export function storageDateToLocalDate(storageDate: string): Date {
  const match = STORAGE_DATE.exec(storageDate);
  if (!match) {
    throw new Error('Дата должна быть в формате ГГГГ-ММ-ДД.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  assertCalendarDay(year, month, day);
  return new Date(year, month - 1, day);
}

export function localDateToStorageDate(date: Date): string {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  assertCalendarDay(year, month, day);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatDisplayDateWithWeekday(storageDate: string): string {
  const date = storageDateToLocalDate(storageDate);
  const weekday = WEEKDAY_SHORT[date.getDay()] ?? '';
  return `${formatDisplayDate(storageDate)}, ${weekday}`;
}

export function formatDisplayTime(hours: number, minutes: number): string {
  if (!Number.isInteger(hours) || hours < 0 || hours > 23) {
    throw new Error('Часы должны быть от 0 до 23.');
  }
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59) {
    throw new Error('Минуты должны быть от 0 до 59.');
  }
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function parseDisplayTime(value: string): { hours: number; minutes: number } {
  const match = DISPLAY_TIME.exec(value.trim());
  if (!match) {
    throw new Error('Время в формате ЧЧ:ММ.');
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    throw new Error('Время в формате ЧЧ:ММ.');
  }
  return { hours, minutes };
}

/** ISO UTC → ДД-ММ-ГГГГ ЧЧ:ММ (локальное время устройства). */
export function formatDisplayDateTimeFromIso(isoUtc: string): string {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Некорректная метка времени.');
  }
  const storage = localDateToStorageDate(date);
  const time = formatDisplayTime(date.getHours(), date.getMinutes());
  return `${formatDisplayDate(storage)} ${time}`;
}

/** Маска ввода: оставляет цифры и вставляет дефисы ДД-ММ-ГГГГ. */
export function maskDisplayDateInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) {
    return digits;
  }
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
}
