import { getDemoStatusForWeekday } from '@/features/today/demo-today';
import { getCurrentWeek } from '@/utils/calendar';

describe('демо-статусы недели', () => {
  test('статус зависит от weekday, а не от позиции в ряду', () => {
    // Пятница 4 декабря 2026
    const friday = new Date(2026, 11, 4);
    const mondayWeek = getCurrentWeek(friday, 'monday');
    const sundayWeek = getCurrentWeek(friday, 'sunday');

    const mondayFriday = mondayWeek.find((day) => day.isToday);
    const sundayFriday = sundayWeek.find((day) => day.isToday);

    expect(mondayFriday?.weekday).toBe(5);
    expect(sundayFriday?.weekday).toBe(5);
    expect(getDemoStatusForWeekday(mondayFriday!.weekday)).toBe(
      getDemoStatusForWeekday(sundayFriday!.weekday),
    );
    expect(getDemoStatusForWeekday(5)).toBe('planned');
  });
});
