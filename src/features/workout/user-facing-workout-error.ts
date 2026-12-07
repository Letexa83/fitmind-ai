/**
 * Понятные сообщения для экрана тренировки.
 * Техническая причина (SQLite и т.п.) остаётся в console.error / исходном Error.
 */
export function toUserFacingWorkoutError(
  error: unknown,
  fallbackAction: 'delete_set' | 'save_set' | 'generic' = 'generic',
): string {
  if (error instanceof Error) {
    const message = error.message.trim();
    if (/CHECK constraint failed:\s*set_index/i.test(message)) {
      return friendlyFor(fallbackAction);
    }
    if (/UNIQUE constraint failed.*set_index/i.test(message)) {
      return friendlyFor(fallbackAction);
    }
    if (/FOREIGN KEY constraint failed/i.test(message)) {
      return friendlyFor(fallbackAction);
    }
    if (/constraint failed/i.test(message) || /Error code 19/i.test(message)) {
      return friendlyFor(fallbackAction);
    }
    if (/лимит подходов/i.test(message)) {
      return message;
    }
    if (/[А-Яа-яЁё]/.test(message)) {
      return message;
    }
  }
  return friendlyFor(fallbackAction);
}

function friendlyFor(action: 'delete_set' | 'save_set' | 'generic'): string {
  switch (action) {
    case 'delete_set':
      return 'Не удалось удалить подход. Попробуйте ещё раз.';
    case 'save_set':
      return 'Не удалось сохранить подход. Попробуйте ещё раз.';
    default:
      return 'Не удалось выполнить действие. Попробуйте ещё раз.';
  }
}

export function logWorkoutDiagnostic(error: unknown, context: string): void {
  const detail =
    error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  console.error(`[workout] ${context}: ${detail}`);
}
