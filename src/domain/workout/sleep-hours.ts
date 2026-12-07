/**
 * Продолжительность сна в часах (0…24), дробная часть сохраняется.
 * SQLite: readiness_logs.sleep_hours REAL — не INTEGER.
 */

const SLEEP_INPUT = /^(\d{1,2})([.,](\d{0,2}))?$/;

export function sanitizeSleepHoursInput(raw: string): string {
  const normalized = raw.replace(/\s/g, '').replace(',', '.');
  let seenDot = false;
  let digitsBefore = 0;
  let digitsAfter = 0;
  let out = '';
  for (const char of normalized) {
    if (char >= '0' && char <= '9') {
      if (!seenDot) {
        if (digitsBefore >= 2) {
          continue;
        }
        digitsBefore += 1;
        out += char;
      } else {
        if (digitsAfter >= 2) {
          continue;
        }
        digitsAfter += 1;
        out += char;
      }
      continue;
    }
    if ((char === '.' || char === ',') && !seenDot && digitsBefore > 0) {
      seenDot = true;
      out += ',';
    }
  }
  return out;
}

/**
 * Парсит ввод пользователя. Пустая строка → null.
 * Незавершённый ввод с хвостовым разделителем («7,») → incomplete.
 */
export function parseSleepHoursInput(
  raw: string,
): { hours: number | null; incomplete: boolean } {
  const text = sanitizeSleepHoursInput(raw).trim();
  if (!text) {
    return { hours: null, incomplete: false };
  }
  if (text.endsWith(',')) {
    return { hours: null, incomplete: true };
  }
  const match = SLEEP_INPUT.exec(text.replace(',', '.'));
  if (!match) {
    return { hours: null, incomplete: true };
  }
  const whole = Number(match[1]);
  const frac = match[3] !== undefined && match[3] !== '' ? match[3] : null;
  const hours = frac == null ? whole : Number(`${whole}.${frac}`);
  if (!Number.isFinite(hours) || hours < 0 || hours > 24) {
    return { hours: null, incomplete: true };
  }
  return { hours, incomplete: false };
}

/** Отображение в поле: запятая как десятичный разделитель. */
export function formatSleepHoursInput(hours: number | null): string {
  if (hours == null) {
    return '';
  }
  if (Number.isInteger(hours)) {
    return String(hours);
  }
  // До 2 знаков без лишних нулей: 7.5 → 7,5; 7.25 → 7,25
  const fixed = Number(hours.toFixed(2));
  return String(fixed).replace('.', ',');
}

/** Расшифровка: 7,5 → «7 ч 30 мин». */
export function formatSleepHoursLabel(hours: number | null): string | null {
  if (hours == null) {
    return null;
  }
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (m === 0) {
    return `${h} ч`;
  }
  return `${h} ч ${m} мин`;
}
