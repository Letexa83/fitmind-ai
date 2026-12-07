/**
 * Шаг изменения веса: оборудование → упражнение → настройка пользователя.
 * Ручной ввод произвольного веса не запрещается.
 */

export function parseWeightInput(raw: string): number | null {
  const trimmed = raw.trim().replace(',', '.');
  if (trimmed.length === 0) {
    return null;
  }
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return Number.NaN;
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    return Number.NaN;
  }
  return value;
}

export function formatWeightInput(value: number | null): string {
  if (value === null) {
    return '';
  }
  if (!Number.isFinite(value)) {
    return '';
  }
  // Без лишних нулей: 8, 8.5, 2.25
  return String(Number(value.toFixed(3)));
}

export function nextWeightOnStep(input: {
  current: number | null;
  direction: 1 | -1;
  stepKg: number;
  allowedValues?: readonly number[] | null;
}): number | null {
  const step = input.stepKg > 0 ? input.stepKg : 1;
  const allowed = input.allowedValues?.filter((value) => Number.isFinite(value) && value >= 0);

  if (allowed && allowed.length > 0) {
    const sorted = [...allowed].sort((a, b) => a - b);
    if (input.current === null) {
      return input.direction > 0 ? sorted[0]! : null;
    }
    if (input.direction > 0) {
      const next = sorted.find((value) => value > input.current! + 1e-9);
      return next ?? sorted[sorted.length - 1]!;
    }
    const prev = [...sorted].reverse().find((value) => value < input.current! - 1e-9);
    return prev ?? sorted[0]!;
  }

  if (input.current === null) {
    return input.direction > 0 ? step : null;
  }
  const next = Math.round((input.current + input.direction * step) * 1000) / 1000;
  return next < 0 ? 0 : next;
}

export function isWeightAllowed(
  weightKg: number,
  allowedValues: readonly number[] | null | undefined,
): boolean {
  if (!allowedValues || allowedValues.length === 0) {
    return true;
  }
  return allowedValues.some((value) => Math.abs(value - weightKg) < 1e-6);
}
