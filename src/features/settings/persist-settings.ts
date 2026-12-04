import type { SQLiteDatabase } from 'expo-sqlite';

import { saveAppSettings } from '@/database/repositories/settings-repository';
import type { AppSettings } from '@/domain/settings/schemas';
import { nowIsoUtc } from '@/utils/datetime';

export type SettingsPatch = Partial<Omit<AppSettings, 'id' | 'updatedAt'>>;

type PersistSettingsQueueOptions = {
  db: SQLiteDatabase;
  getCurrent: () => AppSettings;
  onSaved: (settings: AppSettings) => void;
  onError: (message: string) => void;
};

/**
 * Очередь записи настроек: быстрые переключатели не затирают друг друга.
 * Каждое изменение сразу мержится в «последнее намерение», а на диск
 * уходит актуальное состояние после предыдущей записи.
 */
export function createPersistSettingsQueue({
  db,
  getCurrent,
  onSaved,
  onError,
}: PersistSettingsQueueOptions) {
  let latest = getCurrent();
  let chain: Promise<void> = Promise.resolve();

  function syncFromStore() {
    latest = getCurrent();
  }

  function enqueue(patch: SettingsPatch): Promise<AppSettings> {
    latest = {
      ...latest,
      ...patch,
      id: 'default',
      updatedAt: nowIsoUtc(),
    };
    onSaved(latest);

    const writePromise = chain.then(async () => {
      const toSave = latest;
      await saveAppSettings(db, toSave);
      onSaved(toSave);
      return toSave;
    });

    chain = writePromise.then(
      () => undefined,
      (error: unknown) => {
        const message =
          error instanceof Error ? error.message : 'Не удалось сохранить настройки.';
        onError(message);
        return undefined;
      },
    );

    return writePromise;
  }

  return {
    syncFromStore,
    enqueue,
    getLatest: () => latest,
  };
}
