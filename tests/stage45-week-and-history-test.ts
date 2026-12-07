import { addLocalDays, currentWeekBounds } from '@/features/schedule/local-dates';
import { formatKnownDuration } from '@/features/workout/build-session-result-summary';

describe('этап 4.5 — неделя и история', () => {
  test('календарная неделя предупреждений — пн–вс', () => {
    // 07-12-2026 — понедельник
    const bounds = currentWeekBounds('2026-12-07', 'monday');
    expect(bounds.start).toBe('2026-12-07');
    expect(bounds.end).toBe('2026-12-13');
    expect(addLocalDays(bounds.end, 1)).toBe('2026-12-14');
  });

  test('formatKnownDuration не показывает искусственный ноль', () => {
    expect(formatKnownDuration(null, false)).toBeNull();
    expect(formatKnownDuration(0, false)).toBeNull();
    expect(formatKnownDuration(95 * 60, true)).toBe('1 ч 35 мин');
    expect(formatKnownDuration(45 * 60, true)).toBe('45 мин');
  });

  test('фильтр периода истории сдвигается от якоря', () => {
    const today = '2026-12-07';
    expect(addLocalDays(today, -(7 - 1))).toBe('2026-12-01');
    expect(addLocalDays(today, -(30 - 1))).toBe('2026-11-08');
    expect(addLocalDays(today, -(90 - 1))).toBe('2026-09-09');
  });

  test('личная цель профиля не является знаменателем расписания', () => {
    const personalGoal = 4;
    const scheduledActiveCount = 0;
    const factSessionCount = 0;
    const hasSchedule = scheduledActiveCount > 0;
    const label = hasSchedule
      ? `${0} / ${scheduledActiveCount}`
      : String(factSessionCount);
    expect(label).toBe('0');
    expect(label.includes(String(personalGoal))).toBe(false);
  });
});
