import {
  buildWeeklyScheduleGrid,
  countWeeklyAssignments,
  countWorkoutTypes,
} from '@/features/programs/schedule-summary';

describe('сводка расписания программы', () => {
  const templates = [
    { name: 'Тренировка A', weekdays: [1, 5] },
    { name: 'Тренировка B', weekdays: [3, 0] },
  ];

  test('типы тренировок и назначения считаются отдельно', () => {
    expect(countWorkoutTypes(templates)).toBe(2);
    expect(countWeeklyAssignments(templates)).toBe(4);
  });

  test('сетка недели показывает A/B и отдых', () => {
    const grid = buildWeeklyScheduleGrid(templates, 'monday');
    const byDay = Object.fromEntries(grid.map((cell) => [cell.shortLabel, cell.compactLabel]));
    expect(byDay.Пн).toBe('A');
    expect(byDay.Вт).toBe('отдых');
    expect(byDay.Ср).toBe('B');
    expect(byDay.Пт).toBe('A');
    expect(byDay.Вс).toBe('B');
  });
});
