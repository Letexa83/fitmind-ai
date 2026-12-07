import { addLocalDays, isValidLocalDate } from '@/features/schedule/local-dates';

export const ACTIVE_FUTURE_SCHEDULE_STATUSES = ['PLANNED', 'IN_PROGRESS'] as const;

export type SuggestableWorkout = {
  localDate: string;
  status: string;
  programId: string;
  programName?: string;
  planningCycleId?: string | null;
  cycleNumber?: number | null;
  cycleEndDate?: string | null;
};

export type SuggestedCycleStart = {
  suggestedStartDate: string;
  lastActiveWorkoutDate: string | null;
  lastProgramId: string | null;
  lastProgramName: string | null;
  lastCycleId: string | null;
  lastCycleNumber: number | null;
  lastCycleEndDate: string | null;
  explanation: string;
};

/**
 * Дата начала следующего цикла: день после последней действующей тренировки,
 * но не раньше сегодня. CANCELLED / MISSED / EXCLUDED / COMPLETED не учитываются.
 */
export function suggestNextCycleStartDate(
  today: string,
  workouts: readonly SuggestableWorkout[],
): SuggestedCycleStart {
  if (!isValidLocalDate(today)) {
    throw new Error('Текущая дата задана неверно.');
  }

  const active = workouts.filter((workout) =>
    (ACTIVE_FUTURE_SCHEDULE_STATUSES as readonly string[]).includes(workout.status),
  );

  if (active.length === 0) {
    return {
      suggestedStartDate: today,
      lastActiveWorkoutDate: null,
      lastProgramId: null,
      lastProgramName: null,
      lastCycleId: null,
      lastCycleNumber: null,
      lastCycleEndDate: null,
      explanation:
        'В календаре нет будущих запланированных тренировок. Предлагаем начать программу сегодня.',
    };
  }

  let last = active[0]!;
  for (const workout of active) {
    if (workout.localDate > last.localDate) {
      last = workout;
    }
  }

  const nextDay = addLocalDays(last.localDate, 1);
  const suggestedStartDate = nextDay < today ? today : nextDay;

  return {
    suggestedStartDate,
    lastActiveWorkoutDate: last.localDate,
    lastProgramId: last.programId,
    lastProgramName: last.programName ?? null,
    lastCycleId: last.planningCycleId ?? null,
    lastCycleNumber: last.cycleNumber ?? null,
    lastCycleEndDate: last.cycleEndDate ?? null,
    explanation: `Последняя запланированная тренировка: ${last.localDate}. Предлагаемая дата начала следующего цикла: ${suggestedStartDate}.`,
  };
}
