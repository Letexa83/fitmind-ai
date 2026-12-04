import { useColorScheme } from 'react-native';

import type { ThemeMode } from '@/domain/settings/schemas';
import { darkPalette, lightPalette, type AppPalette } from '@/theme/palettes';
import { useAppStore } from '@/stores/app-store';

export function useResolvedTheme(): {
  isDark: boolean;
  palette: AppPalette;
  themeMode: ThemeMode;
} {
  const themeMode = useAppStore((state) => state.settings.themeMode);
  const systemScheme = useColorScheme();

  const isDark =
    themeMode === 'dark' || (themeMode === 'system' && systemScheme !== 'light');

  return {
    isDark,
    palette: isDark ? darkPalette : lightPalette,
    themeMode,
  };
}
