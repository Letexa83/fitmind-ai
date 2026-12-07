import {
  formatSleepHoursInput,
  formatSleepHoursLabel,
  parseSleepHoursInput,
  sanitizeSleepHoursInput,
} from '@/domain/workout/sleep-hours';
import { readinessLogSchema } from '@/domain/workout/readiness';

describe('дробная продолжительность сна', () => {
  test('парсит целые, запятую и точку без округления до целых', () => {
    expect(parseSleepHoursInput('7').hours).toBe(7);
    expect(parseSleepHoursInput('7,25').hours).toBe(7.25);
    expect(parseSleepHoursInput('7.5').hours).toBe(7.5);
    expect(parseSleepHoursInput('7,75').hours).toBe(7.75);
    expect(parseSleepHoursInput('0').hours).toBe(0);
    expect(parseSleepHoursInput('').hours).toBeNull();
  });

  test('хвостовой разделитель не превращается в целое число', () => {
    expect(parseSleepHoursInput('7,').incomplete).toBe(true);
    expect(parseSleepHoursInput('7,').hours).toBeNull();
    expect(sanitizeSleepHoursInput('7.')).toBe('7,');
  });

  test('расшифровка часов и минут', () => {
    expect(formatSleepHoursLabel(7)).toBe('7 ч');
    expect(formatSleepHoursLabel(7.5)).toBe('7 ч 30 мин');
    expect(formatSleepHoursLabel(7.25)).toBe('7 ч 15 мин');
    expect(formatSleepHoursLabel(7.75)).toBe('7 ч 45 мин');
    expect(formatSleepHoursLabel(null)).toBeNull();
  });

  test('формат поля сохраняет дробь', () => {
    expect(formatSleepHoursInput(7.5)).toBe('7,5');
    expect(formatSleepHoursInput(7.25)).toBe('7,25');
    expect(formatSleepHoursInput(7)).toBe('7');
  });

  test('Zod readiness допускает дробные sleepHours (не int)', () => {
    const parsed = readinessLogSchema.parse({
      id: '11111111-1111-4111-8111-111111111111',
      workoutSessionId: '22222222-2222-4222-8222-222222222222',
      phase: 'PRE',
      sleepHours: 7.5,
      sleepQuality: null,
      energyLevel: null,
      muscleFatigue: null,
      hasPain: null,
      painLocation: null,
      overallFeeling: null,
      comment: null,
      createdAt: '2026-12-07T10:00:00.000Z',
      updatedAt: '2026-12-07T10:00:00.000Z',
    });
    expect(parsed.sleepHours).toBe(7.5);
  });
});
