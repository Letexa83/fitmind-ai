import type { SQLiteDatabase } from 'expo-sqlite';

import { applyMigration001 } from './migrations/001_initial';
import { applyMigration002 } from './migrations/002_exercises_programs_schedule';
import { applyMigration003 } from './migrations/003_schedule_admin_and_timezone';
import { applyMigration004 } from './migrations/004_program_duration_days';
import { applyMigration005 } from './migrations/005_planning_cycles';
import { applyMigration006 } from './migrations/006_workout_sessions';
import { applyMigration007 } from './migrations/007_workout_settings';
import { applyMigration008 } from './migrations/008_session_reopen_events';
import { applyMigration009 } from './migrations/009_suggest_previous_results';
import { applyMigration010 } from './migrations/010_rest_timer_hierarchy';
import { applyMigration011 } from './migrations/011_treadmill_load_kind';
import { applyMigration012 } from './migrations/012_photos_and_icon_key';
import { applyMigration013 } from './migrations/013_equipment_catalog_key';
import { applyMigration014 } from './migrations/014_user_display_name';
import { seedStage3ReferenceData } from './seeds/stage3-seed';

export type MigrationStep = {
  version: number;
  name: string;
  apply: (db: SQLiteDatabase) => Promise<void>;
};

/** Порядок важен: каждая миграция поднимает схему ровно на одну версию. */
export const MIGRATIONS: readonly MigrationStep[] = [
  {
    version: 1,
    name: '001_initial',
    apply: applyMigration001,
  },
  {
    version: 2,
    name: '002_exercises_programs_schedule',
    apply: applyMigration002,
  },
  {
    version: 3,
    name: '003_schedule_admin_and_timezone',
    apply: applyMigration003,
  },
  {
    version: 4,
    name: '004_program_duration_days',
    apply: applyMigration004,
  },
  {
    version: 5,
    name: '005_planning_cycles',
    apply: applyMigration005,
  },
  {
    version: 6,
    name: '006_workout_sessions',
    apply: applyMigration006,
  },
  {
    version: 7,
    name: '007_workout_settings',
    apply: applyMigration007,
  },
  {
    version: 8,
    name: '008_session_reopen_events',
    apply: applyMigration008,
  },
  {
    version: 9,
    name: '009_suggest_previous_results',
    apply: applyMigration009,
  },
  {
    version: 10,
    name: '010_rest_timer_hierarchy',
    apply: applyMigration010,
  },
  {
    version: 11,
    name: '011_treadmill_load_kind',
    apply: applyMigration011,
  },
  {
    version: 12,
    name: '012_photos_and_icon_key',
    apply: applyMigration012,
  },
  {
    version: 13,
    name: '013_equipment_catalog_key',
    apply: applyMigration013,
  },
  {
    version: 14,
    name: '014_user_display_name',
    apply: applyMigration014,
  },
];

export const DATABASE_VERSION = MIGRATIONS[MIGRATIONS.length - 1]?.version ?? 0;

/**
 * Возвращает версии миграций, которые нужно применить к базе с `currentVersion`.
 * Нужна и рантайму, и тестам — чтобы следующая версия не перепрыгивалась.
 */
export function selectPendingMigrationVersions(
  migrations: readonly { version: number }[],
  currentVersion: number,
  targetVersion: number,
): number[] {
  if (currentVersion < 0) {
    throw new Error('Версия базы не может быть отрицательной.');
  }

  return migrations
    .filter(
      (migration) =>
        migration.version > currentVersion && migration.version <= targetVersion,
    )
    .map((migration) => migration.version);
}

export function listPendingMigrationVersions(
  currentVersion: number,
  targetVersion: number = DATABASE_VERSION,
): number[] {
  return selectPendingMigrationVersions(MIGRATIONS, currentVersion, targetVersion);
}

export async function migrateDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON');

  const result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let currentVersion = result?.user_version ?? 0;

  if (currentVersion > DATABASE_VERSION) {
    throw new Error(
      `База данных новее приложения (версия ${currentVersion} > ${DATABASE_VERSION}). Обновите приложение.`,
    );
  }

  for (const migration of MIGRATIONS) {
    if (currentVersion >= migration.version) {
      continue;
    }

    await migration.apply(db);
    currentVersion = migration.version;
    await db.execAsync(`PRAGMA user_version = ${currentVersion}`);
  }

  await db.execAsync('PRAGMA foreign_keys = ON');
  await seedStage3ReferenceData(db);
}
