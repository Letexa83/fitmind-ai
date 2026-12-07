import {
  DATABASE_VERSION,
  listPendingMigrationVersions,
  MIGRATIONS,
  selectPendingMigrationVersions,
} from '@/database/migrate';

describe('миграции базы данных', () => {
  test('текущая версия схемы равна последней миграции', () => {
    expect(DATABASE_VERSION).toBe(5);
    expect(MIGRATIONS.map((item) => item.version)).toEqual([1, 2, 3, 4, 5]);
    expect(MIGRATIONS.map((item) => item.name)).toEqual([
      '001_initial',
      '002_exercises_programs_schedule',
      '003_schedule_admin_and_timezone',
      '004_program_duration_days',
      '005_planning_cycles',
    ]);
  });

  test('с пустой базы применяются миграции 1–5', () => {
    expect(listPendingMigrationVersions(0)).toEqual([1, 2, 3, 4, 5]);
  });

  test('после версии 1 ожидаются миграции 2–5', () => {
    expect(listPendingMigrationVersions(1)).toEqual([2, 3, 4, 5]);
  });

  test('после версии 4 ожидается миграция 5', () => {
    expect(listPendingMigrationVersions(4)).toEqual([5]);
  });

  test('после версии 5 ожидающие миграции пусты', () => {
    expect(listPendingMigrationVersions(5)).toEqual([]);
  });

  test('будущие версии применяются по одной, без перепрыгивания', () => {
    const steps = [{ version: 1 }, { version: 2 }, { version: 3 }];

    expect(selectPendingMigrationVersions(steps, 0, 3)).toEqual([1, 2, 3]);
    expect(selectPendingMigrationVersions(steps, 1, 3)).toEqual([2, 3]);
    expect(selectPendingMigrationVersions(steps, 2, 3)).toEqual([3]);
    expect(selectPendingMigrationVersions(steps, 1, 2)).toEqual([2]);
  });
});
