import {
  OPEN_WORKOUT_SESSION_STATUSES,
  TERMINAL_WORKOUT_SESSION_STATUSES,
  type WorkoutSessionStatus,
} from '@/domain/workout/constants';

const ALLOWED_TRANSITIONS: Record<WorkoutSessionStatus, readonly WorkoutSessionStatus[]> = {
  IN_PROGRESS: ['PAUSED', 'COMPLETED', 'PARTIALLY_COMPLETED', 'ABANDONED', 'DISCARDED'],
  PAUSED: ['IN_PROGRESS', 'COMPLETED', 'PARTIALLY_COMPLETED', 'ABANDONED', 'DISCARDED'],
  COMPLETED: ['IN_PROGRESS'],
  PARTIALLY_COMPLETED: ['IN_PROGRESS'],
  ABANDONED: ['IN_PROGRESS'],
  DISCARDED: [],
};

export const REOPENABLE_WORKOUT_SESSION_STATUSES: readonly WorkoutSessionStatus[] = [
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'ABANDONED',
];

export function isOpenWorkoutSessionStatus(status: WorkoutSessionStatus): boolean {
  return (OPEN_WORKOUT_SESSION_STATUSES as readonly string[]).includes(status);
}

export function isTerminalWorkoutSessionStatus(status: WorkoutSessionStatus): boolean {
  return (TERMINAL_WORKOUT_SESSION_STATUSES as readonly string[]).includes(status);
}

export function isReopenableWorkoutSessionStatus(status: WorkoutSessionStatus): boolean {
  return (REOPENABLE_WORKOUT_SESSION_STATUSES as readonly string[]).includes(status);
}

export function canTransitionWorkoutSession(
  from: WorkoutSessionStatus,
  to: WorkoutSessionStatus,
): boolean {
  if (from === to) {
    return false;
  }
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertWorkoutSessionTransition(
  from: WorkoutSessionStatus,
  to: WorkoutSessionStatus,
): void {
  if (!canTransitionWorkoutSession(from, to)) {
    throw new Error(`Недопустимый переход статуса тренировки: ${from} → ${to}.`);
  }
}

/**
 * Явное возобновление завершённой сегодняшней сессии.
 * Автоматический переход запрещён — только через reopenWorkoutSession.
 */
export function assertCanReopenWorkoutSession(input: {
  status: WorkoutSessionStatus;
  localDate: string;
  today: string;
  hasOtherOpenSession: boolean;
}): void {
  if (!isReopenableWorkoutSessionStatus(input.status)) {
    if (input.status === 'DISCARDED') {
      throw new Error('Аннулированную тренировку возобновить нельзя.');
    }
    throw new Error('Возобновить можно только завершённую, частично выполненную или прерванную тренировку.');
  }
  if (input.localDate !== input.today) {
    throw new Error(
      'Через этот сценарий можно возобновить только тренировку текущей даты. Исторические правки — в этапе 4.5.',
    );
  }
  if (input.hasOtherOpenSession) {
    throw new Error('Сначала завершите или продолжите другую незавершённую тренировку.');
  }
}

/**
 * Полное завершение: все плановые элементы COMPLETED,
 * без SKIPPED/PARTIAL/NOT_STARTED среди FROM_PLAN.
 * Свободная тренировка без плана: достаточно наличия подтверждённых результатов.
 */
export function resolveCompletionStatus(input: {
  source: 'SCHEDULED' | 'FREE' | 'MANUAL';
  hasConfirmedResults: boolean;
  plannedItemCount: number;
  completedPlannedCount: number;
  partialOrSkippedPlannedCount: number;
  forcePartial?: boolean;
  abandon?: boolean;
}): 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'ABANDONED' {
  if (input.abandon === true) {
    if (!input.hasConfirmedResults) {
      throw new Error('Прерывание без результатов недоступно: используйте аннулирование.');
    }
    return 'ABANDONED';
  }

  if (!input.hasConfirmedResults) {
    throw new Error('Нельзя завершить тренировку без фактических результатов.');
  }

  if (
    (input.source === 'FREE' || input.source === 'MANUAL') &&
    input.plannedItemCount === 0
  ) {
    return 'COMPLETED';
  }

  if (input.forcePartial === true || input.partialOrSkippedPlannedCount > 0) {
    return 'PARTIALLY_COMPLETED';
  }

  if (
    input.plannedItemCount > 0 &&
    input.completedPlannedCount >= input.plannedItemCount &&
    input.partialOrSkippedPlannedCount === 0
  ) {
    return 'COMPLETED';
  }

  return 'PARTIALLY_COMPLETED';
}

/** Активная продолжительность: wall-clock минус накопленные паузы/простои. */
export function computeActiveDurationSeconds(input: {
  startedAt: string;
  endedAt: string;
  pauseDurationSeconds: number | null;
}): number {
  const startedMs = Date.parse(input.startedAt);
  const endedMs = Date.parse(input.endedAt);
  if (!Number.isFinite(startedMs) || !Number.isFinite(endedMs)) {
    return 0;
  }
  const wall = Math.max(0, Math.round((endedMs - startedMs) / 1000));
  const pauses = Math.max(0, input.pauseDurationSeconds ?? 0);
  return Math.max(0, wall - pauses);
}

/** Секунды простоя между завершением и возобновлением. */
export function computeReopenInactiveSeconds(endedAt: string, reopenedAt: string): number {
  const endedMs = Date.parse(endedAt);
  const reopenedMs = Date.parse(reopenedAt);
  if (!Number.isFinite(endedMs) || !Number.isFinite(reopenedMs) || reopenedMs < endedMs) {
    return 0;
  }
  return Math.round((reopenedMs - endedMs) / 1000);
}

/** open_guard: 1 для открытой сессии, null для закрытой — согласовано с CHECK и UNIQUE. */
export function openGuardForStatus(status: WorkoutSessionStatus): 1 | null {
  return isOpenWorkoutSessionStatus(status) ? 1 : null;
}
