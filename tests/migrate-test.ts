import {
  DATABASE_VERSION,
  listPendingMigrationVersions,
  MIGRATIONS,
  selectPendingMigrationVersions,
} from '@/database/migrate';

describe('миграции базы данных', () => {
  test('текущая версия схемы равна последней миграции', () => {
    expect(DATABASE_VERSION).toBe(8);
    expect(MIGRATIONS.map((item) => item.version)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(MIGRATIONS.map((item) => item.name)).toEqual([
      '001_initial',
      '002_exercises_programs_schedule',
      '003_schedule_admin_and_timezone',
      '004_program_duration_days',
      '005_planning_cycles',
      '006_workout_sessions',
      '007_workout_settings',
      '008_session_reopen_events',
    ]);
  });

  test('с пустой базы применяются миграции 1–8', () => {
    expect(listPendingMigrationVersions(0)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  test('после версии 5 ожидаются миграции 6–8', () => {
    expect(listPendingMigrationVersions(5)).toEqual([6, 7, 8]);
  });

  test('после версии 7 ожидается миграция 8', () => {
    expect(listPendingMigrationVersions(7)).toEqual([8]);
  });

  test('после версии 8 ожидающие миграции пусты', () => {
    expect(listPendingMigrationVersions(8)).toEqual([]);
  });

  test('будущие версии применяются по одной, без перепрыгивания', () => {
    const steps = [{ version: 1 }, { version: 2 }, { version: 3 }];

    expect(selectPendingMigrationVersions(steps, 0, 3)).toEqual([1, 2, 3]);
    expect(selectPendingMigrationVersions(steps, 1, 3)).toEqual([2, 3]);
    expect(selectPendingMigrationVersions(steps, 2, 3)).toEqual([3]);
    expect(selectPendingMigrationVersions(steps, 1, 2)).toEqual([2]);
  });
});
