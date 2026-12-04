export type RescheduleState = {
  localDate: string;
  originalLocalDate: string;
  isRescheduled: boolean;
};

/** Исходная дата слота не меняется. Отметка «перенесена» зависит от неё, а не от прошлой даты. */
export function nextRescheduleState(
  workout: { originalLocalDate: string },
  nextLocalDate: string,
): RescheduleState {
  return {
    localDate: nextLocalDate,
    originalLocalDate: workout.originalLocalDate,
    isRescheduled: nextLocalDate !== workout.originalLocalDate,
  };
}
