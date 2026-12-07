import type {
  CardioInterval,
  CardioSession,
  StrengthSet,
  WorkoutItem,
} from '@/domain/workout/schemas';

export type WorkoutItemWithSets = {
  item: WorkoutItem;
  sets: StrengthSet[];
  cardio: CardioSession | null;
  cardioIntervals: CardioInterval[];
};

function confirmedCount(sets: readonly StrengthSet[]): number {
  return sets.filter((set) => set.status === 'CONFIRMED').length;
}

function hasConfirmedResult(view: WorkoutItemWithSets): boolean {
  return confirmedCount(view.sets) > 0 || view.cardio?.status === 'CONFIRMED';
}

/** Рабочий незавершённый: ещё не ушёл в сворачиваемый раздел. */
function isWorkingIncomplete(view: WorkoutItemWithSets): boolean {
  const status = view.item.status;
  return status === 'NOT_STARTED' || status === 'IN_PROGRESS';
}

/**
 * Выбор раскрытой карточки: явное предпочтение → IN_PROGRESS →
 * с подтверждёнными подходами → первое рабочее незавершённое.
 * Не авто-раскрывает завершённые/пропущенные.
 */
export function resolveActiveWorkoutItemId(
  views: readonly WorkoutItemWithSets[],
  preferredItemId: string | null,
): string | null {
  if (views.length === 0) {
    return null;
  }

  if (
    preferredItemId &&
    preferredItemId.length > 0 &&
    views.some((view) => view.item.id === preferredItemId)
  ) {
    return preferredItemId;
  }

  const inProgress = views.find((view) => view.item.status === 'IN_PROGRESS');
  if (inProgress) {
    return inProgress.item.id;
  }

  const withResults = views.find(
    (view) => isWorkingIncomplete(view) && hasConfirmedResult(view),
  );
  if (withResults) {
    return withResults.item.id;
  }

  return views.find(isWorkingIncomplete)?.item.id ?? null;
}

export function suggestNextIncompleteItemId(
  views: readonly WorkoutItemWithSets[],
  currentItemId: string,
): string | null {
  const incomplete = views.filter(isWorkingIncomplete);
  if (incomplete.length === 0) {
    return null;
  }
  const currentIndex = incomplete.findIndex((view) => view.item.id === currentItemId);
  if (currentIndex >= 0 && currentIndex < incomplete.length - 1) {
    return incomplete[currentIndex + 1]?.item.id ?? null;
  }
  return incomplete.find((view) => view.item.id !== currentItemId)?.item.id ?? null;
}

export function countItemSetProgress(sets: readonly StrengthSet[]): {
  confirmed: number;
  planned: number;
} {
  const planned = sets.filter((set) => set.setType === 'WORKING' || set.status === 'CONFIRMED').length;
  const workingPlanned = sets.filter((set) => set.setType === 'WORKING').length;
  return {
    confirmed: confirmedCount(sets),
    planned: workingPlanned > 0 ? workingPlanned : planned,
  };
}
