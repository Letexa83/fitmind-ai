import { suggestNextCycleStartDate } from '@/features/schedule/suggest-cycle-start';

describe('предложение даты начала цикла', () => {
  test('пустой календарь → сегодня', () => {
    const result = suggestNextCycleStartDate('2026-12-07', []);
    expect(result.suggestedStartDate).toBe('2026-12-07');
    expect(result.lastActiveWorkoutDate).toBeNull();
  });

  test('последняя действующая → следующий день', () => {
    const result = suggestNextCycleStartDate('2026-12-07', [
      {
        localDate: '2027-01-13',
        status: 'PLANNED',
        programId: '00000000-0000-4000-8000-000000000001',
        programName: 'Цикл A',
        cycleNumber: 1,
        cycleEndDate: '2027-01-13',
      },
    ]);
    expect(result.suggestedStartDate).toBe('2027-01-14');
    expect(result.lastActiveWorkoutDate).toBe('2027-01-13');
  });

  test('перенос учитывает актуальную дату', () => {
    const result = suggestNextCycleStartDate('2026-12-07', [
      {
        localDate: '2027-01-16',
        status: 'PLANNED',
        programId: '00000000-0000-4000-8000-000000000001',
      },
    ]);
    expect(result.suggestedStartDate).toBe('2027-01-17');
  });

  test('CANCELLED не учитывается', () => {
    const result = suggestNextCycleStartDate('2026-12-07', [
      {
        localDate: '2027-01-10',
        status: 'PLANNED',
        programId: '00000000-0000-4000-8000-000000000001',
      },
      {
        localDate: '2027-01-13',
        status: 'CANCELLED',
        programId: '00000000-0000-4000-8000-000000000001',
      },
    ]);
    expect(result.suggestedStartDate).toBe('2027-01-11');
  });

  test('EXCLUDED_FROM_PLAN не влияет', () => {
    const result = suggestNextCycleStartDate('2026-12-07', [
      {
        localDate: '2027-01-10',
        status: 'PLANNED',
        programId: '00000000-0000-4000-8000-000000000001',
      },
      {
        localDate: '2027-01-20',
        status: 'EXCLUDED_FROM_PLAN',
        programId: '00000000-0000-4000-8000-000000000001',
      },
    ]);
    expect(result.suggestedStartDate).toBe('2027-01-11');
  });

  test('предложение не раньше сегодня', () => {
    const result = suggestNextCycleStartDate('2027-02-01', [
      {
        localDate: '2027-01-10',
        status: 'PLANNED',
        programId: '00000000-0000-4000-8000-000000000001',
      },
    ]);
    expect(result.suggestedStartDate).toBe('2027-02-01');
  });
});
