import {
  formatDisplayDate,
  formatDisplayDateWithWeekday,
  formatDisplayTime,
  isValidStorageDate,
  localDateToStorageDate,
  maskDisplayDateInput,
  parseDisplayDate,
  storageDateToLocalDate,
  tryParseDisplayDate,
} from '@/utils/display-date';

describe('пользовательский формат дат ДД-ММ-ГГГГ', () => {
  test('форматирует и разбирает дату без смещения', () => {
    expect(formatDisplayDate('2026-12-04')).toBe('04-12-2026');
    expect(parseDisplayDate('04-12-2026')).toBe('2026-12-04');
    expect(parseDisplayDate('09-01-2027')).toBe('2027-01-09');
  });

  test('отклоняет несуществующие даты и принимает високосный год', () => {
    expect(() => parseDisplayDate('31-02-2026')).toThrow();
    expect(() => parseDisplayDate('29-02-2025')).toThrow();
    expect(parseDisplayDate('29-02-2024')).toBe('2024-02-29');
    expect(isValidStorageDate('2024-02-29')).toBe(true);
    expect(isValidStorageDate('2025-02-29')).toBe(false);
  });

  test('маска ввода и безопасный tryParse', () => {
    expect(maskDisplayDateInput('04122026')).toBe('04-12-2026');
    expect(maskDisplayDateInput('04')).toBe('04');
    expect(tryParseDisplayDate('04-13-2026')).toBeNull();
  });

  test('локальная Date не сдвигает календарный день', () => {
    const date = storageDateToLocalDate('2026-12-04');
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(11);
    expect(date.getDate()).toBe(4);
    expect(localDateToStorageDate(date)).toBe('2026-12-04');
  });

  test('время и подпись с днём недели', () => {
    expect(formatDisplayTime(9, 5)).toBe('09:05');
    expect(formatDisplayDateWithWeekday('2026-12-04')).toMatch(/^04-12-2026, /);
  });
});
