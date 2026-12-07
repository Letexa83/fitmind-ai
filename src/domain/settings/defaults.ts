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
    autoStartRestTimer: true,
    preferredPoolLengthMeters: null,
    preferredSwimStroke: null,
    defaultDumbbellWeightStepKg: 2.5,
    readinessSurveyPreEnabled: true,
    readinessSurveyPostEnabled: true,
    updatedAt: nowIsoUtc(),
  };
}
