import type { SQLiteDatabase } from 'expo-sqlite';

import { createDefaultAppSettings } from '@/domain/settings/defaults';
import { createPersistSettingsQueue } from '@/features/settings/persist-settings';

jest.mock('@/database/repositories/settings-repository', () => ({
  saveAppSettings: jest.fn(async () => undefined),
}));

const { saveAppSettings } = jest.requireMock(
  '@/database/repositories/settings-repository',
) as {
  saveAppSettings: jest.Mock;
};

describe('очередь сохранения настроек', () => {
  beforeEach(() => {
    saveAppSettings.mockClear();
    saveAppSettings.mockImplementation(async () => undefined);
  });

  test('быстрые правки не затирают друг друга', async () => {
    let current = createDefaultAppSettings();
    const saved: typeof current[] = [];

    const queue = createPersistSettingsQueue({
      db: {} as SQLiteDatabase,
      getCurrent: () => current,
      onSaved: (next) => {
        current = next;
        saved.push(next);
      },
      onError: () => undefined,
    });

    const first = queue.enqueue({ vibrationEnabled: false });
    const second = queue.enqueue({ soundEnabled: false });
    const third = queue.enqueue({ themeMode: 'light' });

    await Promise.all([first, second, third]);

    expect(current.vibrationEnabled).toBe(false);
    expect(current.soundEnabled).toBe(false);
    expect(current.themeMode).toBe('light');

    const lastWritten = saveAppSettings.mock.calls.at(-1)?.[1];
    expect(lastWritten).toMatchObject({
      vibrationEnabled: false,
      soundEnabled: false,
      themeMode: 'light',
    });
  });

  test('ошибка записи не ломает следующую попытку', async () => {
    let current = createDefaultAppSettings();
    const errors: string[] = [];

    saveAppSettings
      .mockImplementationOnce(async () => {
        throw new Error('диск занят');
      })
      .mockImplementation(async () => undefined);

    const queue = createPersistSettingsQueue({
      db: {} as SQLiteDatabase,
      getCurrent: () => current,
      onSaved: (next) => {
        current = next;
      },
      onError: (message) => {
        errors.push(message);
      },
    });

    await expect(queue.enqueue({ vibrationEnabled: false })).rejects.toThrow('диск занят');
    await queue.enqueue({ soundEnabled: false });

    expect(errors[0]).toContain('диск занят');
    expect(current.soundEnabled).toBe(false);
    expect(saveAppSettings).toHaveBeenCalledTimes(2);
  });
});
