import type { WeekStartsOn } from '@/domain/settings/schemas';

const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const weekdayFormatter = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' });

function capitalize(value: string): string {
  if (value.length === 0) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatLongDate(date: Date): string {
  return capitalize(dateFormatter.format(date));
}

function startOfWeek(date: Date, weekStartsOn: WeekStartsOn): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const day = start.getDay();

  if (weekStartsOn === 'sunday') {
    start.setDate(start.getDate() - day);
    return start;
  }

  const distanceFromMonday = day === 0 ? 6 : day - 1;
  start.setDate(start.getDate() - distanceFromMonday);
  return start;
}

function isSameDay(left: Date, right: Date): boolean {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

export type WeekDay = {
  label: string;
  dayNumber: number;
  /** 0 = воскресенье … 6 = суббота (как Date.getDay). */
  weekday: number;
  isToday: boolean;
};

export function getCurrentWeek(
  today: Date,
  weekStartsOn: WeekStartsOn = 'monday',
): WeekDay[] {
  const start = startOfWeek(today, weekStartsOn);

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const rawLabel = weekdayFormatter.format(date).replace('.', '');

    return {
      label: capitalize(rawLabel),
      dayNumber: date.getDate(),
      weekday: date.getDay(),
      isToday: isSameDay(date, today),
    };
  });
}
