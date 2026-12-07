import type { SQLiteDatabase } from 'expo-sqlite';

import catalogJson from '@/database/seeds/catalog/fitmind_catalog_v1.json';
import { collectDatabaseStats, type DatabaseStats } from '@/features/catalog/database-stats';
import {
  importPortableCatalog,
  prepareCatalogImport,
  type CatalogImportResult,
} from '@/features/catalog/import-portable-catalog';
import {
  cleanupSelectedData,
  type CleanupResult,
  type CleanupSelection,
} from '@/features/catalog/prepare-test-db-cleanup';

export type PrepareMode = 'import_only' | 'clean_and_import';

export type PreparePreview = {
  stats: DatabaseStats;
  catalogExercises: number;
  catalogEquipment: number;
  catalogPlaces: number;
  validationIssues: number;
  validationBlocked: boolean;
};

export type PrepareResult = {
  cleanup: CleanupResult | null;
  imported: CatalogImportResult;
  statsAfter: DatabaseStats;
};

export async function buildPreparePreview(db: SQLiteDatabase): Promise<PreparePreview> {
  const stats = await collectDatabaseStats(db);
  const { catalog, issues } = prepareCatalogImport(catalogJson);
  const hardIssues = issues.filter((issue) => !issue.message.includes('неизвестное место'));
  return {
    stats,
    catalogExercises: catalog?.exercises.length ?? 0,
    catalogEquipment: catalog?.equipment.length ?? 0,
    catalogPlaces: catalog?.places.length ?? 0,
    validationIssues: issues.length,
    validationBlocked: !catalog || hardIssues.length > 0,
  };
}

export async function runPrepareTestDatabase(
  db: SQLiteDatabase,
  input: {
    mode: PrepareMode;
    selection: CleanupSelection;
  },
): Promise<PrepareResult> {
  const preview = await buildPreparePreview(db);
  if (preview.validationBlocked) {
    throw new Error('Каталог не прошёл валидацию. Импорт отменён.');
  }
  if (preview.stats.openSessions > 0) {
    throw new Error('Есть открытая тренировка. Сначала закройте её.');
  }

  let cleanup: CleanupResult | null = null;
  if (input.mode === 'clean_and_import') {
    if (
      !input.selection.trainingData &&
      !input.selection.catalogData &&
      !input.selection.bodyMeasurements
    ) {
      throw new Error('Выберите хотя бы одну категорию для очистки.');
    }
    cleanup = await cleanupSelectedData(db, input.selection);
  }

  const imported = await importPortableCatalog(db, catalogJson);
  const statsAfter = await collectDatabaseStats(db);
  return { cleanup, imported, statsAfter };
}
