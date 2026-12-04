import { ZodError } from 'zod';

export function errorMessage(error: unknown): string {
  if (error instanceof ZodError) {
    const russian = error.issues.find((issue) => /[А-Яа-яЁё]/.test(issue.message));
    return russian?.message ?? 'Проверьте введённые данные.';
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return 'Не удалось выполнить действие.';
}
