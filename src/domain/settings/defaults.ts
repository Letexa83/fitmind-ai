import { nowIsoUtc } from '@/utils/datetime';

import type { AppSettings } from './schemas';

export function createDefaultAppSettings(): AppSettings {
  return {
    id: 'default',
    themeMode: 'dark',
    weekStartsOn: 'monday',
    defaultRestSeconds: 90,
    vibrationEnabled: true,
    soundEnabled: true,
    keepAwakeDuringWorkout: true,
    updatedAt: nowIsoUtc(),
  };
}
