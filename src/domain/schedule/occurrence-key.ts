const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(value: string, label: string): void {
  if (!UUID.test(value)) {
    throw new Error(`${label} должен быть UUID.`);
  }
}

function assertLocalDate(value: string): void {
  if (!LOCAL_DATE.test(value)) {
    throw new Error('Дата слота расписания должна быть в формате ГГГГ-ММ-ДД.');
  }
}

/**
 * Стабильный ключ автогенерации фиксированного графика.
 * Дата в ключе — исходный слот, а не дата после переноса.
 */
export function fixedScheduleOccurrenceKey(
  programId: string,
  logicalTemplateId: string,
  originalLocalDate: string,
): string {
  assertUuid(programId, 'Идентификатор программы');
  assertUuid(logicalTemplateId, 'Идентификатор дня программы');
  assertLocalDate(originalLocalDate);
  return `fixed:${programId}:${logicalTemplateId}:${originalLocalDate}`;
}

/** Ключ тренировки, которую пользователь поставил вручную. */
export function manualScheduleOccurrenceKey(scheduledWorkoutId: string): string {
  assertUuid(scheduledWorkoutId, 'Идентификатор запланированной тренировки');
  return `manual:${scheduledWorkoutId}`;
}
