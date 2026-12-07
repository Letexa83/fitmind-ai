import {
  PROGRAM_LIST_STATUS_LABEL,
  resolveProgramEndDate,
  resolveProgramListStatus,
} from '@/features/programs/program-list-status';
import { buildActivateMessage } from '@/features/programs/program-lifecycle';

describe('статус программы в списке', () => {
  test('активная всегда зелёная', () => {
    expect(
      resolveProgramListStatus(
        {
          isActive: true,
          isArchived: false,
          startDate: '2026-01-01',
          durationDays: 30,
          cycleLengthWeeks: null,
        },
        '2026-12-07',
      ),
    ).toBe('active');
  });

  test('срок прошёл — finished', () => {
    expect(
      resolveProgramListStatus(
        {
          isActive: false,
          isArchived: false,
          startDate: '2026-11-01',
          durationDays: 7,
          cycleLengthWeeks: null,
        },
        '2026-12-07',
      ),
    ).toBe('finished');
  });

  test('иначе inactive', () => {
    expect(
      resolveProgramListStatus(
        {
          isActive: false,
          isArchived: false,
          startDate: '2026-12-10',
          durationDays: 30,
          cycleLengthWeeks: null,
        },
        '2026-12-07',
      ),
    ).toBe('inactive');
  });

  test('окончание = старт + duration − 1', () => {
    expect(
      resolveProgramEndDate({
        isActive: false,
        isArchived: false,
        startDate: '2026-12-15',
        durationDays: 30,
        cycleLengthWeeks: null,
      }),
    ).toBe('2027-01-13');
  });

  test('подписи статусов на русском', () => {
    expect(PROGRAM_LIST_STATUS_LABEL.active).toContain('актив');
  });
});

describe('buildActivateMessage', () => {
  test('для фиксированного графика предлагает планирование цикла', () => {
    const message = buildActivateMessage({ scheduleMode: 'fixed_weekly' });
    expect(message).toContain('Программа активна');
    expect(message.toLowerCase()).toContain('цикл');
  });

  test('для плавающего графика просит ручные даты', () => {
    expect(buildActivateMessage({ scheduleMode: 'floating' })).toContain('плавающего');
  });
});
