import { nowIsoUtc } from '@/utils/datetime';

import type { AppSettings } from './schemas';

export function createDefaultAppSettings(): AppSettings {
  return {
    id: 'default',
    themeMode: 'dark',
    weekStartsOn: 'monday',
    defaultRestSeconds: 90,
    defaultWarmupRestSeconds: 45,
    vibrationEnabled: true,
    soundEnabled: true,
    keepAwakeDuringWorkout: true,
    autoStartRestTimer: true,
    autoStartRestAfterLastPlanned: true,
    preferredPoolLengthMeters: null,
    preferredSwimStroke: null,
    defaultDumbbellWeightStepKg: 1,
    readinessSurveyPreEnabled: true,
    readinessSurveyPostEnabled: true,
    suggestPreviousResultsEnabled: true,
    updatedAt: nowIsoUtc(),
  };
}
