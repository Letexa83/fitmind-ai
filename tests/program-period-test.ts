import {
  enumerateFixedWorkoutDates,
  resolveProgramPeriod,
  resolveRollingWindow,
  summarizeFixedSchedule,
} from '@/features/schedule/program-period';
import { planFixedHorizonSlots } from '@/features/schedule/horizon-plan';
import { fixedScheduleOccurrenceKey } from '@/domain/schedule/occurrence-key';

function testId(index: number): string {
  return `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

describe('период программы и генерация календаря', () => {
  const templates = [
    { logicalTemplateId: testId(1), name: 'Пн', weekdays: [1] },
    { logicalTemplateId: testId(2), name: 'Ср', weekdays: [3] },
    { logicalTemplateId: testId(3), name: 'Пт', weekdays: [5] },
    { logicalTemplateId: testId(4), name: 'Вс', weekdays: [0] },
  ];

  test('сценарий 1: середина месяца, 30 дней, Пн/Ср/Пт/Вс', () => {
    const period = resolveProgramPeriod('2026-12-15', 30);
    expect(period.endDate).toBe('2027-01-13');

    const summary = summarizeFixedSchedule(period, templates);
    expect(summary.firstWorkoutDate).toBe('2026-12-16');
    expect(summary.lastWorkoutDate).toBe('2027-01-13');
    expect(summary.totalCount).toBe(17);
    expect(summary.countsByMonth['2026-12']).toBe(9);
    expect(summary.countsByMonth['2027-01']).toBe(8);
  });

  test('сценарий 2: старт в следующем месяце не зависит от today', () => {
    const programId = testId(10);
    const cycleId = testId(11);
    const slots = planFixedHorizonSlots({
      programId,
      cycleId,
      today: '2026-12-07',
      startDate: '2027-01-10',
      durationDays: 30,
      templates: templates.map((template, index) => ({
        id: testId(20 + index),
        logicalTemplateId: template.logicalTemplateId,
        programVersionId: testId(30),
        name: template.name,
        weekdays: template.weekdays,
      })),
      existingOccurrenceKeys: new Set(),
    });
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((slot) => slot.originalLocalDate >= '2027-01-10')).toBe(true);
    expect(slots.every((slot) => slot.originalLocalDate <= '2027-02-08')).toBe(true);
    expect(slots[0]?.originalLocalDate).toBe('2027-01-10');
  });

  test('сценарий 3: старт дальше 28 дней от today — полный период', () => {
    const period = resolveProgramPeriod('2027-03-01', 30);
    const summary = summarizeFixedSchedule(period, templates);
    expect(summary.totalCount).toBe(
      enumerateFixedWorkoutDates(period, templates).length,
    );
    expect(summary.firstWorkoutDate).toBeTruthy();
    expect(summary.lastWorkoutDate).toBeTruthy();
  });

  test('длительности 7/28/30/31/60/90 дают ожидаемое число слотов', () => {
    const cases = [7, 28, 30, 31, 60, 90];
    for (const days of cases) {
      const period = resolveProgramPeriod('2026-12-01', days);
      const count = enumerateFixedWorkoutDates(period, templates).length;
      expect(count).toBe(summarizeFixedSchedule(period, templates).totalCount);
      expect(count).toBeGreaterThan(0);
    }
  });

  test('границы месяцев и високосный февраль', () => {
    expect(resolveProgramPeriod('2026-12-20', 20).endDate).toBe('2027-01-08');
    expect(resolveProgramPeriod('2027-01-25', 20).endDate).toBe('2027-02-13');
    expect(resolveProgramPeriod('2028-02-20', 15).endDate).toBe('2028-03-05');
    expect(resolveProgramPeriod('2027-02-20', 15).endDate).toBe('2027-03-06');
  });

  test('ключ включает cycleId и не дублируется при повторе', () => {
    const programId = testId(40);
    const cycleId = testId(41);
    const logicalTemplateId = testId(1);
    const key = fixedScheduleOccurrenceKey(programId, cycleId, logicalTemplateId, '2026-12-16');
    expect(key).toBe(`fixed:${programId}:${cycleId}:${logicalTemplateId}:2026-12-16`);

    const templatesForPlan = [
      {
        id: testId(50),
        logicalTemplateId,
        programVersionId: testId(51),
        weekdays: [3] as const,
      },
    ];
    const first = planFixedHorizonSlots({
      programId,
      cycleId,
      today: '2026-12-01',
      startDate: '2026-12-15',
      durationDays: 14,
      templates: templatesForPlan,
      existingOccurrenceKeys: new Set(),
    });
    const keys = new Set(
      first.map((slot) =>
        fixedScheduleOccurrenceKey(programId, cycleId, slot.logicalTemplateId, slot.originalLocalDate),
      ),
    );
    expect(
      planFixedHorizonSlots({
        programId,
        cycleId,
        today: '2026-12-01',
        startDate: '2026-12-15',
        durationDays: 14,
        templates: templatesForPlan,
        existingOccurrenceKeys: keys,
      }),
    ).toEqual([]);
  });

  test('новый цикл может занять дату, исключённую в старом цикле', () => {
    const programId = testId(60);
    const oldCycle = testId(61);
    const newCycle = testId(62);
    const logicalTemplateId = testId(1);
    const excludedKey = fixedScheduleOccurrenceKey(
      programId,
      oldCycle,
      logicalTemplateId,
      '2027-01-10',
    );
    const slots = planFixedHorizonSlots({
      programId,
      cycleId: newCycle,
      today: '2026-12-07',
      startDate: '2027-01-10',
      durationDays: 7,
      templates: [
        {
          id: testId(70),
          logicalTemplateId,
          programVersionId: testId(71),
          weekdays: [0, 1, 2, 3, 4, 5, 6],
        },
      ],
      existingOccurrenceKeys: new Set([excludedKey]),
    });
    expect(slots.some((slot) => slot.originalLocalDate === '2027-01-10')).toBe(true);
  });

  test('скользящее окно для бессрочного цикла не раньше startDate', () => {
    const window = resolveRollingWindow('2026-12-07', '2027-01-10', 28);
    expect(window.startDate).toBe('2027-01-10');
    expect(window.endDate).toBe('2027-02-06');
  });
});
