import { computeStrengthVolume, effectiveLoadKgForVolume } from '@/domain/workout/strength-volume';
import { decodeRir, encodeRir, formatRirLabel } from '@/domain/workout/rir';
import {
  formatWeightInput,
  nextWeightOnStep,
  parseWeightInput,
} from '@/domain/workout/weight-step';
import { computeRestRemainingMs } from '@/features/workout/rest-timer';
import type { RestTimer } from '@/domain/workout/schemas';

describe('силовой объём', () => {
  test('две гантели PER_DUMBBELL: 8×15×4×2 = 960', () => {
    const sets = Array.from({ length: 4 }, () => ({
      status: 'CONFIRMED' as const,
      setType: 'WORKING' as const,
      actualWeightKg: 8,
      actualReps: 15,
      weightAccountingMode: 'PER_DUMBBELL' as const,
      implementCount: 2,
      side: 'BOTH' as const,
    }));
    expect(computeStrengthVolume(sets).workingVolumeKg).toBe(960);
    expect(computeStrengthVolume(sets).totalVolumeKg).toBe(960);
  });

  test('PAIR_TOTAL не удваивает повторно', () => {
    expect(
      effectiveLoadKgForVolume({
        weightKg: 16,
        weightAccountingMode: 'PAIR_TOTAL',
        implementCount: 2,
      }),
    ).toBe(16);
    const volume = computeStrengthVolume([
      {
        status: 'CONFIRMED',
        setType: 'WORKING',
        actualWeightKg: 16,
        actualReps: 15,
        weightAccountingMode: 'PAIR_TOTAL',
        implementCount: 2,
        side: 'BOTH',
      },
    ]);
    expect(volume.workingVolumeKg).toBe(240);
  });

  test('разминочный и рабочий объём разделены', () => {
    const volume = computeStrengthVolume([
      {
        status: 'CONFIRMED',
        setType: 'WARMUP',
        actualWeightKg: 20,
        actualReps: 15,
        weightAccountingMode: 'STACK',
        implementCount: null,
        side: null,
      },
      {
        status: 'CONFIRMED',
        setType: 'WORKING',
        actualWeightKg: 40,
        actualReps: 12,
        weightAccountingMode: 'STACK',
        implementCount: null,
        side: null,
      },
      {
        status: 'CONFIRMED',
        setType: 'WORKING',
        actualWeightKg: 40,
        actualReps: 12,
        weightAccountingMode: 'STACK',
        implementCount: null,
        side: null,
      },
      {
        status: 'CONFIRMED',
        setType: 'WORKING',
        actualWeightKg: 40,
        actualReps: 12,
        weightAccountingMode: 'STACK',
        implementCount: null,
        side: null,
      },
      {
        status: 'CONFIRMED',
        setType: 'WORKING',
        actualWeightKg: 40,
        actualReps: 12,
        weightAccountingMode: 'STACK',
        implementCount: null,
        side: null,
      },
      {
        status: 'PLANNED',
        setType: 'WORKING',
        actualWeightKg: 40,
        actualReps: 12,
        weightAccountingMode: 'STACK',
        implementCount: null,
        side: null,
      },
    ]);
    expect(volume.warmupVolumeKg).toBe(300);
    expect(volume.workingVolumeKg).toBe(1920);
    expect(volume.totalVolumeKg).toBe(2220);
  });

  test('BODYWEIGHT не даёт вымышленный тоннаж', () => {
    const volume = computeStrengthVolume([
      {
        status: 'CONFIRMED',
        setType: 'WORKING',
        actualWeightKg: null,
        actualReps: 10,
        weightAccountingMode: 'BODYWEIGHT',
        implementCount: null,
        side: null,
      },
    ]);
    expect(volume.totalVolumeKg).toBeNull();
    expect(volume.hasUnsupportedVolume).toBe(true);
  });
});

describe('RIR', () => {
  test('4+ хранится флагом без числа 4', () => {
    expect(encodeRir('four_plus')).toEqual({ rir: null, rirIsFourPlus: true });
    expect(decodeRir({ rir: null, rirIsFourPlus: true })).toBe('four_plus');
    expect(formatRirLabel({ rir: null, rirIsFourPlus: true })).toBe('RIR 4+');
  });

  test('отсутствие оценки — null', () => {
    expect(encodeRir('none')).toEqual({ rir: null, rirIsFourPlus: false });
    expect(formatRirLabel({ rir: null, rirIsFourPlus: false })).toBeNull();
  });
});

describe('шаг веса', () => {
  test('точка и запятая', () => {
    expect(parseWeightInput('8,5')).toBe(8.5);
    expect(parseWeightInput('8.5')).toBe(8.5);
    expect(parseWeightInput('')).toBeNull();
    expect(Number.isNaN(parseWeightInput('abc') as number)).toBe(true);
  });

  test('пустое поле не становится нулём автоматически', () => {
    expect(formatWeightInput(null)).toBe('');
    expect(nextWeightOnStep({ current: null, direction: -1, stepKg: 0.5 })).toBeNull();
  });

  test('фиксированные значения оборудования', () => {
    expect(
      nextWeightOnStep({
        current: 10,
        direction: 1,
        stepKg: 2.5,
        allowedValues: [5, 10, 15, 20],
      }),
    ).toBe(15);
  });
});

describe('таймер отдыха', () => {
  test('остаток по endsAt и пауза', () => {
    const running: RestTimer = {
      id: 't1',
      workoutSessionId: 's1',
      strengthSetId: null,
      status: 'RUNNING',
      startedAt: '2026-12-07T10:00:00.000Z',
      endsAt: '2026-12-07T10:01:30.000Z',
      remainingMsWhenPaused: null,
      durationMs: 90_000,
      updatedAt: '2026-12-07T10:00:00.000Z',
    };
    const at = Date.parse('2026-12-07T10:00:30.000Z');
    expect(computeRestRemainingMs(running, at).remainingMs).toBe(60_000);

    const paused: RestTimer = {
      ...running,
      status: 'PAUSED',
      endsAt: null,
      remainingMsWhenPaused: 45_000,
    };
    expect(computeRestRemainingMs(paused, at).remainingMs).toBe(45_000);
  });
});
