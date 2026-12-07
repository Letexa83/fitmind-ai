import {
  DATABASE_VERSION,
  listPendingMigrationVersions,
  MIGRATIONS,
  selectPendingMigrationVersions,
} from '@/database/migrate';

describe('миграции базы данных', () => {
  test('текущая версия схемы равна последней миграции', () => {
    expect(DATABASE_VERSION).toBe(12);
    expect(MIGRATIONS.map((item) => item.version)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    expect(MIGRATIONS.map((item) => item.name)).toEqual([
      '001_initial',
      '002_exercises_programs_schedule',
      '003_schedule_admin_and_timezone',
      '004_program_duration_days',
      '005_planning_cycles',
      '006_workout_sessions',
      '007_workout_settings',
      '008_session_reopen_events',
      '009_suggest_previous_results',
      '010_rest_timer_hierarchy',
      '011_treadmill_load_kind',
      '012_photos_and_icon_key',
    ]);
  });

  test('с пустой базы применяются миграции 1–12', () => {
    expect(listPendingMigrationVersions(0)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  test('после версии 5 ожидаются миграции 6–12', () => {
    expect(listPendingMigrationVersions(5)).toEqual([6, 7, 8, 9, 10, 11, 12]);
  });

  test('после версии 9 ожидаются миграции 10–12', () => {
    expect(listPendingMigrationVersions(9)).toEqual([10, 11, 12]);
  });

  test('после версии 10 ожидаются миграции 11–12', () => {
    expect(listPendingMigrationVersions(10)).toEqual([11, 12]);
  });

  test('после версии 11 ожидается миграция 12', () => {
    expect(listPendingMigrationVersions(11)).toEqual([12]);
  });

  test('после версии 12 ожидающие миграции пусты', () => {
    expect(listPendingMigrationVersions(12)).toEqual([]);
  });

  test('будущие версии применяются по одной, без перепрыгивания', () => {
    const steps = [{ version: 1 }, { version: 2 }, { version: 3 }];

    expect(selectPendingMigrationVersions(steps, 0, 3)).toEqual([1, 2, 3]);
    expect(selectPendingMigrationVersions(steps, 1, 3)).toEqual([2, 3]);
    expect(selectPendingMigrationVersions(steps, 2, 3)).toEqual([3]);
    expect(selectPendingMigrationVersions(steps, 1, 2)).toEqual([2]);
  });
});
