import { planLoadParamsSchema } from '@/domain/programs/load-params';
import type { CardioActualParams } from '@/domain/workout/cardio-params';
import type { WorkoutItemStatus } from '@/domain/workout/constants';

const DISTANCE_TOLERANCE_METERS = 1;
const DURATION_TOLERANCE_SECONDS = 15;

/**
 * Степень выполнения плана после явного завершения упражнения.
 * CONFIRMED ≠ автоматически COMPLETED.
 */
export function resolveCardioItemCompletionStatus(input: {
  addSource: 'FROM_PLAN' | 'ADDED' | 'REPLACEMENT';
  planParamsJson: string;
  actual: CardioActualParams;
}): Extract<WorkoutItemStatus, 'COMPLETED' | 'PARTIAL'> {
  if (input.addSource === 'ADDED') {
    // Свободный блок без исходного плана — не PARTIAL.
    return 'COMPLETED';
  }

  const parsed = planLoadParamsSchema.safeParse(JSON.parse(input.planParamsJson));
  if (!parsed.success) {
    return 'PARTIAL';
  }
  const plan = parsed.data;
  if (plan.kind === 'strength') {
    return 'PARTIAL';
  }
  if (input.actual.kind !== plan.kind) {
    return 'PARTIAL';
  }

  if (plan.kind === 'swimming' && input.actual.kind === 'swimming') {
    const planDistance = plan.distanceMeters;
    const actualDistance = input.actual.distanceMeters;
    if (actualDistance == null) {
      // Дистанция плана есть, факта нет — неизвестно / не полный план.
      return 'PARTIAL';
    }
    if (actualDistance + DISTANCE_TOLERANCE_METERS < planDistance) {
      return 'PARTIAL';
    }
    return 'COMPLETED';
  }

  if (plan.kind === 'bike' && input.actual.kind === 'bike') {
    const planDuration = plan.durationSeconds;
    const actualDuration = input.actual.durationSeconds;
    // Сопротивление — параметр нагрузки, не критерий «невыполнения».
    // Дистанция плана — ориентир; ключевой сравнимый критерий — длительность при наличии.
    if (actualDuration == null) {
      // Нет времени: если есть дистанция ≥ плана — считаем состоявшимся.
      const planDistance = plan.distanceMeters;
      const actualDistance = input.actual.distanceMeters;
      if (actualDistance != null && actualDistance + DISTANCE_TOLERANCE_METERS >= planDistance) {
        return 'COMPLETED';
      }
      return 'PARTIAL';
    }
    if (actualDuration + DURATION_TOLERANCE_SECONDS < planDuration) {
      return 'PARTIAL';
    }
    return 'COMPLETED';
  }

  if (plan.kind === 'treadmill' && input.actual.kind === 'treadmill') {
    // Режим и наклон — параметры нагрузки, не критерий провала.
    const planDuration = plan.durationSeconds;
    const actualDuration = input.actual.durationSeconds;
    if (planDuration != null) {
      if (actualDuration == null) {
        const planDistance = plan.distanceMeters;
        const actualDistance = input.actual.distanceMeters;
        if (
          planDistance != null &&
          actualDistance != null &&
          actualDistance + DISTANCE_TOLERANCE_METERS >= planDistance
        ) {
          return 'COMPLETED';
        }
        return 'PARTIAL';
      }
      if (actualDuration + DURATION_TOLERANCE_SECONDS < planDuration) {
        return 'PARTIAL';
      }
      return 'COMPLETED';
    }
    const planDistance = plan.distanceMeters;
    if (planDistance == null) {
      return 'COMPLETED';
    }
    const actualDistance = input.actual.distanceMeters;
    if (actualDistance == null) {
      return 'PARTIAL';
    }
    if (actualDistance + DISTANCE_TOLERANCE_METERS < planDistance) {
      return 'PARTIAL';
    }
    return 'COMPLETED';
  }

  return 'PARTIAL';
}
