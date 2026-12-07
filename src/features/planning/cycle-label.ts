import { formatDisplayDate } from '@/utils/display-date';

/** Пользовательская подпись цикла по периоду, без номера. */
export function formatCyclePeriodTitle(input: {
  startDate: string;
  endDate: string | null;
}): string {
  if (input.endDate) {
    return `Цикл с ${formatDisplayDate(input.startDate)} по ${formatDisplayDate(input.endDate)}`;
  }
  return `Цикл с ${formatDisplayDate(input.startDate)}`;
}

export function formatCyclePeriodShort(input: {
  startDate: string;
  endDate: string | null;
}): string {
  if (input.endDate) {
    return `${formatDisplayDate(input.startDate)} – ${formatDisplayDate(input.endDate)}`;
  }
  return `с ${formatDisplayDate(input.startDate)}`;
}
