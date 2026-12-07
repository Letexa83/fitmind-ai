import type { StrengthSetType } from '@/domain/workout/constants';

export const MAX_STRENGTH_SET_INDEX = 100;

/**
 * Следующий свободный физический set_index (1..100).
 * Не использует значения вне CHECK.
 */
export function allocateNextSetIndex(existingIndexes: readonly number[]): number {
  const max = existingIndexes.reduce((acc, value) => Math.max(acc, value), 0);
  const next = max + 1;
  if (next > MAX_STRENGTH_SET_INDEX) {
    throw new Error(
      `Достигнут лимит подходов (${MAX_STRENGTH_SET_INDEX}). Удалите лишние перед добавлением.`,
    );
  }
  return next;
}

/**
 * План безопасной перенумерации после удаления индекса `deletedIndex`.
 * Каждый шаг: k → k-1, где слот k-1 уже свободен. Все значения в 1..100.
 */
export function planShiftDownAfterDelete(
  remainingIndexesAsc: readonly number[],
  deletedIndex: number,
): { from: number; to: number }[] {
  const shifts: { from: number; to: number }[] = [];
  for (const index of remainingIndexesAsc) {
    if (index > deletedIndex) {
      shifts.push({ from: index, to: index - 1 });
    }
  }
  return shifts;
}

/** Пользовательская метка: Р1/Р2 для разминки, 1/2/3 для рабочих. */
export function buildDisplaySetLabels(
  sets: readonly { id: string; setType: StrengthSetType; setIndex: number }[],
): Map<string, string> {
  const ordered = [...sets].sort((a, b) => a.setIndex - b.setIndex);
  const labels = new Map<string, string>();
  let warmup = 0;
  let working = 0;
  for (const set of ordered) {
    if (set.setType === 'WARMUP') {
      warmup += 1;
      labels.set(set.id, `Р${warmup}`);
    } else {
      working += 1;
      labels.set(set.id, String(working));
    }
  }
  return labels;
}

export function summarizeSetCounts(
  sets: readonly { setType: StrengthSetType; status: string }[],
  plannedWorking: number | null,
): {
  workingConfirmed: number;
  workingTotal: number;
  warmupConfirmed: number;
  extraConfirmed: number;
  plannedWorking: number | null;
  plannedConfirmed: number;
  totalConfirmed: number;
  /** Значение блока «По плану» / рабочие без плана. */
  planValue: string;
  planCaption: string;
  extraValue: string;
  warmupValue: string;
  totalLabel: string;
} {
  const working = sets.filter((set) => set.setType === 'WORKING');
  const warmup = sets.filter((set) => set.setType === 'WARMUP');
  const workingConfirmed = working.filter((set) => set.status === 'CONFIRMED').length;
  const warmupConfirmed = warmup.filter((set) => set.status === 'CONFIRMED').length;
  const planned = plannedWorking !== null && plannedWorking > 0 ? plannedWorking : null;
  const plannedConfirmed =
    planned !== null ? Math.min(workingConfirmed, planned) : workingConfirmed;
  const extraConfirmed =
    planned !== null ? Math.max(0, workingConfirmed - planned) : 0;
  const totalConfirmed = workingConfirmed + warmupConfirmed;
  return {
    workingConfirmed,
    workingTotal: working.length,
    warmupConfirmed,
    extraConfirmed,
    plannedWorking: planned,
    plannedConfirmed,
    totalConfirmed,
    planValue:
      planned !== null ? `${plannedConfirmed}/${planned}` : String(workingConfirmed),
    planCaption: planned !== null ? 'По плану' : 'Рабочие',
    extraValue: String(extraConfirmed),
    warmupValue: String(warmupConfirmed),
    totalLabel: `Всего выполнено: ${totalConfirmed} ${pluralApproaches(totalConfirmed)}`,
  };
}

function pluralApproaches(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return 'подход';
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) {
    return 'подхода';
  }
  return 'подходов';
}
