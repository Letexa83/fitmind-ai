/** Семантика RIR: 0–3 точные; 4+ — открытая категория (rirIsFourPlus). */

export type RirSelection = 'none' | 0 | 1 | 2 | 3 | 'four_plus';

export const RIR_OPTIONS: readonly {
  value: RirSelection;
  label: string;
  hint: string;
}[] = [
  { value: 'none', label: 'Не указано', hint: 'Оценка не сохраняется' },
  { value: 0, label: '0', hint: 'Больше повторений выполнить не мог' },
  { value: 1, label: '1', hint: 'Оставалось примерно одно повторение' },
  { value: 2, label: '2', hint: 'Оставалось примерно два повторения' },
  { value: 3, label: '3', hint: 'Оставалось примерно три повторения' },
  { value: 'four_plus', label: '4+', hint: 'Оставалось четыре или больше' },
] as const;

export const RIR_TERM_HINT =
  'RIR (Reps In Reserve) — запас повторений: сколько ещё смогли бы сделать в этом подходе.';

export function encodeRir(selection: RirSelection): {
  rir: number | null;
  rirIsFourPlus: boolean;
} {
  if (selection === 'none') {
    return { rir: null, rirIsFourPlus: false };
  }
  if (selection === 'four_plus') {
    return { rir: null, rirIsFourPlus: true };
  }
  return { rir: selection, rirIsFourPlus: false };
}

export function decodeRir(input: {
  rir: number | null;
  rirIsFourPlus: boolean;
}): RirSelection {
  if (input.rirIsFourPlus) {
    return 'four_plus';
  }
  if (input.rir === null) {
    return 'none';
  }
  if (input.rir === 0 || input.rir === 1 || input.rir === 2 || input.rir === 3) {
    return input.rir;
  }
  return 'none';
}

export function formatRirLabel(input: {
  rir: number | null;
  rirIsFourPlus: boolean;
}): string | null {
  const decoded = decodeRir(input);
  if (decoded === 'none') {
    return null;
  }
  return decoded === 'four_plus' ? 'RIR 4+' : `RIR ${decoded}`;
}
