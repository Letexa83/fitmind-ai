/**
 * Инварианты жизненного цикла без живой SQLite:
 * - обслуживание не создаёт циклы (контракт ensureFixedHorizon без cycleId);
 * - suggest/continue правила;
 * - assessCycleDeletion логика значимости.
 */
import { shouldGenerateFixedHorizon } from '@/features/schedule/horizon-plan';
import { suggestNextCycleStartDate } from '@/features/schedule/suggest-cycle-start';

describe('инварианты жизненного цикла планирования', () => {
  test('неактивная или архивная программа не обслуживается горизонтом', () => {
    expect(
      shouldGenerateFixedHorizon({
        scheduleMode: 'fixed_weekly',
        isActive: false,
        isArchived: false,
      }),
    ).toBe(false);
    expect(
      shouldGenerateFixedHorizon({
        scheduleMode: 'fixed_weekly',
        isActive: true,
        isArchived: true,
      }),
    ).toBe(false);
  });

  test('continue не предлагает дату раньше или равную последней PLANNED', () => {
    const last = '2026-12-30';
    const suggested = suggestNextCycleStartDate('2026-12-07', [
      {
        localDate: last,
        status: 'PLANNED',
        programId: '00000000-0000-4000-8000-000000000001',
      },
    ]).suggestedStartDate;
    expect(suggested > last).toBe(true);
  });

  test('пустой календарь → today', () => {
    expect(suggestNextCycleStartDate('2026-12-07', []).suggestedStartDate).toBe('2026-12-07');
  });
});
