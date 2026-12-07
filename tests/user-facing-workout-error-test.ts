import { toUserFacingWorkoutError } from '@/features/workout/user-facing-workout-error';

describe('toUserFacingWorkoutError', () => {
  test('маскирует SQLite CHECK set_index', () => {
    expect(
      toUserFacingWorkoutError(
        new Error('Error code 19: CHECK constraint failed: set_index BETWEEN 1 AND 100'),
        'delete_set',
      ),
    ).toBe('Не удалось удалить подход. Попробуйте ещё раз.');
  });

  test('маскирует FOREIGN KEY при удалении подхода', () => {
    expect(
      toUserFacingWorkoutError(
        new Error('Error code 19: FOREIGN KEY constraint failed'),
        'delete_set',
      ),
    ).toBe('Не удалось удалить подход. Попробуйте ещё раз.');
  });

  test('сохраняет понятные русские сообщения сервиса', () => {
    expect(
      toUserFacingWorkoutError(new Error('Достигнут лимит подходов (100). Удалите лишние перед добавлением.')),
    ).toMatch(/лимит подходов/i);
  });
});
