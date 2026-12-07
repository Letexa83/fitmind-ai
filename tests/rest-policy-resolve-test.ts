import { resolveRestSettings } from '@/domain/workout/rest-policy';

const app = {
  defaultRestSeconds: 90,
  defaultWarmupRestSeconds: 45,
  autoStartRestTimer: true,
  autoStartRestAfterLastPlanned: false,
};

describe('resolveRestSettings иерархия', () => {
  test('свободная тренировка берёт общие настройки', () => {
    const resolved = resolveRestSettings({
      app,
      program: null,
      exercise: null,
      session: null,
      setType: 'WORKING',
      isLastPlannedWorkingSet: false,
    });
    expect(resolved.durationSeconds).toBe(90);
    expect(resolved.warmupRestSeconds).toBe(45);
    expect(resolved.autoStart).toBe(true);
    expect(resolved.durationSource).toBe('app');
  });

  test('программа переопределяет приложение', () => {
    const resolved = resolveRestSettings({
      app,
      program: {
        autoStartRestTimer: false,
        workingRestSeconds: 120,
        warmupRestSeconds: 30,
      },
      exercise: null,
      session: null,
      setType: 'WORKING',
      isLastPlannedWorkingSet: false,
    });
    expect(resolved.durationSeconds).toBe(120);
    expect(resolved.autoStart).toBe(false);
    expect(resolved.durationSource).toBe('program');
  });

  test('упражнение переопределяет программу', () => {
    const resolved = resolveRestSettings({
      app,
      program: {
        autoStartRestTimer: true,
        workingRestSeconds: 120,
        warmupRestSeconds: 30,
      },
      exercise: {
        restSeconds: 75,
        warmupRestSeconds: 20,
        autoStartRestTimer: null,
      },
      session: null,
      setType: 'WARMUP',
      isLastPlannedWorkingSet: false,
    });
    expect(resolved.durationSeconds).toBe(20);
    expect(resolved.autoStart).toBe(true);
    expect(resolved.durationSource).toBe('exercise');
    expect(resolved.autoStartSource).toBe('program');
  });

  test('сессия переопределяет всё для последующих запусков', () => {
    const resolved = resolveRestSettings({
      app,
      program: { autoStartRestTimer: true, workingRestSeconds: 120, warmupRestSeconds: 30 },
      exercise: { restSeconds: 75, warmupRestSeconds: null, autoStartRestTimer: null },
      session: { autoStartRestTimer: null, workingRestSeconds: 60, warmupRestSeconds: null },
      setType: 'WORKING',
      isLastPlannedWorkingSet: false,
    });
    expect(resolved.durationSeconds).toBe(60);
    expect(resolved.durationSource).toBe('session');
  });

  test('опция «после последнего планового» блокирует только последний плановый', () => {
    const lastPlanned = resolveRestSettings({
      app,
      program: null,
      exercise: null,
      session: null,
      setType: 'WORKING',
      isLastPlannedWorkingSet: true,
    });
    expect(lastPlanned.autoStart).toBe(false);

    const extraBeyondPlan = resolveRestSettings({
      app,
      program: null,
      exercise: null,
      session: null,
      setType: 'WORKING',
      isLastPlannedWorkingSet: false,
    });
    expect(extraBeyondPlan.autoStart).toBe(true);
  });

  test('при включённой опции последний плановый тоже запускает отдых', () => {
    const resolved = resolveRestSettings({
      app: { ...app, autoStartRestAfterLastPlanned: true },
      program: null,
      exercise: null,
      session: null,
      setType: 'WORKING',
      isLastPlannedWorkingSet: true,
    });
    expect(resolved.autoStart).toBe(true);
  });

  test('наследование null не дублирует значения', () => {
    const resolved = resolveRestSettings({
      app,
      program: {
        autoStartRestTimer: null,
        workingRestSeconds: null,
        warmupRestSeconds: null,
      },
      exercise: {
        restSeconds: null,
        warmupRestSeconds: null,
        autoStartRestTimer: null,
      },
      session: null,
      setType: 'WORKING',
      isLastPlannedWorkingSet: false,
    });
    expect(resolved.durationSeconds).toBe(90);
    expect(resolved.durationSource).toBe('app');
  });
});
