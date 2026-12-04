import { create } from 'zustand';

import type { UserProfile } from '@/domain/profile/schemas';
import type { AppSettings } from '@/domain/settings/schemas';
import { createDefaultAppSettings } from '@/domain/settings/defaults';

type AppState = {
  isReady: boolean;
  hasProfile: boolean;
  profile: UserProfile | null;
  settings: AppSettings;
  setBootstrap: (payload: {
    profile: UserProfile | null;
    settings: AppSettings;
  }) => void;
  setProfile: (profile: UserProfile | null) => void;
  setSettings: (settings: AppSettings) => void;
};

export const useAppStore = create<AppState>((set) => ({
  isReady: false,
  hasProfile: false,
  profile: null,
  settings: createDefaultAppSettings(),
  setBootstrap: ({ profile, settings }) =>
    set({
      isReady: true,
      hasProfile: profile !== null,
      profile,
      settings,
    }),
  setProfile: (profile) =>
    set({
      profile,
      hasProfile: profile !== null,
    }),
  setSettings: (settings) => set({ settings }),
}));
