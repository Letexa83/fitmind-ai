import type { StrengthSet, WorkoutItem } from '@/domain/workout/schemas';
import {
  HIDDEN_WORKOUT_ITEM_STATUSES,
  type UserFacingExerciseStatus,
} from '@/theme/workout-item-status';
import type { WorkoutItemWithSets } from '@/features/workout/resolve-active-item';

const HIDDEN = new Set<string>(HIDDEN_WORKOUT_ITEM_STATUSES);

function hasConfirmedSets(sets: readonly StrengthSet[]): boolean {
  return sets.some((set) => set.status === 'CONFIRMED');
}

/**
 * Пользовательский статус упражнения на экране сессии.
 * ACTIVE/PAUSED не пишутся в SQLite — только отображение.
 */
export function resolveUserFacingExerciseStatus(input: {
  item: WorkoutItem;
  sets: readonly StrengthSet[];
  isActive: boolean;
}): UserFacingExerciseStatus {
  if (input.isActive) {
    return 'ACTIVE';
  }
  switch (input.item.status) {
    case 'COMPLETED':
      return 'COMPLETED';
    case 'PARTIAL':
      return 'PARTIAL';
    case 'SKIPPED':
      return 'SKIPPED';
    case 'REPLACED':
      return 'REPLACED';
    case 'IN_PROGRESS':
      return 'PAUSED';
    case 'NOT_STARTED':
    default:
      return hasConfirmedSets(input.sets) ? 'PAUSED' : 'NOT_STARTED';
  }
}

export function isHiddenWorkoutItemStatus(status: WorkoutItem['status']): boolean {
  return HIDDEN.has(status);
}

export function isWorkingIncompleteItem(item: WorkoutItem): boolean {
  return item.status === 'NOT_STARTED' || item.status === 'IN_PROGRESS';
}

export type SessionExercisePartitions = {
  active: WorkoutItemWithSets | null;
  paused: WorkoutItemWithSets[];
  notStarted: WorkoutItemWithSets[];
  hidden: WorkoutItemWithSets[];
};

/** Разделение списков без изменения фактического порядка внутри групп. */
export function partitionSessionExercises(
  views: readonly WorkoutItemWithSets[],
  activeItemId: string | null,
): SessionExercisePartitions {
  const active = views.find((view) => view.item.id === activeItemId) ?? null;
  const rest = views.filter((view) => view.item.id !== activeItemId);

  const hidden: WorkoutItemWithSets[] = [];
  const paused: WorkoutItemWithSets[] = [];
  const notStarted: WorkoutItemWithSets[] = [];

  for (const view of rest) {
    if (isHiddenWorkoutItemStatus(view.item.status)) {
      hidden.push(view);
      continue;
    }
    const status = resolveUserFacingExerciseStatus({
      item: view.item,
      sets: view.sets,
      isActive: false,
    });
    if (status === 'PAUSED') {
      paused.push(view);
    } else {
      notStarted.push(view);
    }
  }

  return { active, paused, notStarted, hidden };
}

export function countFullyCompletedExercises(views: readonly WorkoutItemWithSets[]): number {
  return views.filter((view) => view.item.status === 'COMPLETED').length;
}
