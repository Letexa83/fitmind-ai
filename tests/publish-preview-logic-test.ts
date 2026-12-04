import { computeWeekScheduleCounts } from '@/features/schedule/week-stats';
import { assessProgramDeletion } from '@/features/programs/program-admin';

/**
 * Лёгкие инварианты приёмки без SQLite.
 * Полный publish-sync проверяется вручную на Android и через репозитории в рантайме.
 */

describe('инварианты приёмки этапа 3', () => {
  test('исключённые из плана слоты не портят выполнение недельной цели', () => {
    const counts = computeWeekScheduleCounts([
      { status: 'PLANNED', isRescheduled: false },
      { status: 'PLANNED', isRescheduled: true },
      { status: 'EXCLUDED_FROM_PLAN', isRescheduled: false },
      { status: 'CANCELLED', isRescheduled: false },
    ]);
    expect(counts.planned).toBe(2);
    expect(counts.cancelled).toBe(1);
    expect(counts.rescheduled).toBe(1);
  });
});

// assessProgramDeletion требует БД — проверяем только экспорт модуля.
describe('модуль управления программами', () => {
  test('экспортирует оценку удаления', () => {
    expect(typeof assessProgramDeletion).toBe('function');
  });
});
