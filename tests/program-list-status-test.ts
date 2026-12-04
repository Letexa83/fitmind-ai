import {
  resolveProgramEndDate,
  resolveProgramListStatus,
} from '../src/features/programs/program-list-status';
import { buildActivateMessage } from '../src/features/programs/program-lifecycle';

describe('program-list-status', () => {
  test('активная программа всегда зелёная', () => {
    expect(
      resolveProgramListStatus(
        {
          isActive: true,
          isArchived: false,
          startDate: '2026-01-01',
          durationDays: 7,
        },
        '2026-12-01',
      ),
    ).toBe('active');
  });

  test('после срока — завершена', () => {
    expect(
      resolveProgramListStatus(
        {
          isActive: false,
          isArchived: false,
          startDate: '2026-01-01',
          durationDays: 10,
        },
        '2026-01-20',
      ),
    ).toBe('finished');
  });

  test('до конца срока и неактивна — красная', () => {
    expect(
      resolveProgramListStatus(
        {
          isActive: false,
          isArchived: false,
          startDate: '2026-01-01',
          durationDays: 28,
        },
        '2026-01-10',
      ),
    ).toBe('inactive');
  });

  test('конец программы: старт + длительность − 1', () => {
    expect(
      resolveProgramEndDate({
        isActive: false,
        isArchived: false,
        startDate: '2026-01-01',
        durationDays: 10,
      }),
    ).toBe('2026-01-10');
  });
});

describe('buildActivateMessage', () => {
  test('сообщает о восстановлении слотов', () => {
    const message = buildActivateMessage({
      scheduleMode: 'fixed_weekly',
      startDate: '2026-12-07',
      clearedExcluded: 4,
      created: 4,
    });
    expect(message).toContain('Программа активна');
    expect(message).toContain('4');
    expect(message).toContain('календарь');
  });

  test('для плавающего графика просит ручные даты', () => {
    expect(
      buildActivateMessage({
        scheduleMode: 'floating',
        startDate: null,
        clearedExcluded: 0,
        created: 0,
      }),
    ).toContain('плавающего');
  });
});
