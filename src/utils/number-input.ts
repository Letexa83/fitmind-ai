/** Принимает точку и запятую как десятичный разделитель. */
export function parseDecimalInput(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (normalized.length === 0) {
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return parsed;
}

export function formatDecimalInput(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '';
  }
  return String(value).replace('.', ',');
}

/** Вес хранится и показывается с одним знаком после запятой. */
export function roundWeightKg(value: number): number {
  return Math.round(value * 10) / 10;
}

export function roundHeightCm(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatWeightKg(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '';
  }
  return roundWeightKg(value).toFixed(1).replace('.', ',');
}

export function formatHeightCm(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '';
  }
  const rounded = roundHeightCm(value);
  return Number.isInteger(rounded)
    ? String(rounded)
    : String(rounded).replace('.', ',');
}

export function parseWeightKgInput(value: string): number | null {
  const parsed = parseDecimalInput(value);
  if (parsed === null) {
    return null;
  }
  return roundWeightKg(parsed);
}

export function parseHeightCmInput(value: string): number | null {
  const parsed = parseDecimalInput(value);
  if (parsed === null) {
    return null;
  }
  return roundHeightCm(parsed);
}

const DECIMAL_SEPARATORS = new Set([',', '.', '٫', '，']);

/**
 * Оставляет только цифры и один разделитель.
 * Точка и другие разделители при вводе заменяются на запятую.
 */
export function sanitizeDecimalText(value: string, maxFractionDigits = 1): string {
  let result = '';
  let hasComma = false;

  for (const char of value) {
    if (char >= '0' && char <= '9') {
      if (hasComma) {
        const decimals = result.split(',')[1] ?? '';
        if (decimals.length >= maxFractionDigits) {
          continue;
        }
      }
      result += char;
      continue;
    }

    if (DECIMAL_SEPARATORS.has(char) && !hasComma && maxFractionDigits > 0) {
      if (result.length === 0) {
        result = '0';
      }
      result += ',';
      hasComma = true;
    }
  }

  return result;
}

/** Совместимость со старым именем: вес с одним знаком после запятой. */
export function sanitizeWeightText(value: string): string {
  return sanitizeDecimalText(value, 1);
}
