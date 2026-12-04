import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

import type { AppPalette } from '@/theme/palettes';

export function createPaperTheme(palette: AppPalette, isDark: boolean): MD3Theme {
  const base = isDark ? MD3DarkTheme : MD3LightTheme;

  return {
    ...base,
    dark: isDark,
    colors: {
      ...base.colors,
      primary: palette.primary,
      onPrimary: palette.onPrimary,
      primaryContainer: isDark ? '#1E3A8A' : '#DBEAFE',
      onPrimaryContainer: isDark ? '#DBEAFE' : '#1E3A8A',
      secondary: palette.ai,
      onSecondary: isDark ? '#1F1147' : '#FFFFFF',
      secondaryContainer: isDark ? '#4C1D95' : '#EDE9FE',
      onSecondaryContainer: isDark ? '#EDE9FE' : '#4C1D95',
      background: palette.background,
      onBackground: palette.text,
      surface: palette.card,
      onSurface: palette.text,
      surfaceVariant: isDark ? '#374151' : '#E5E7EB',
      onSurfaceVariant: palette.textMuted,
      outline: palette.border,
      outlineVariant: palette.border,
      error: palette.error,
      onError: palette.onPrimary,
      elevation: {
        ...base.colors.elevation,
        level0: palette.background,
        level1: palette.card,
        level2: isDark ? '#273449' : '#F9FAFB',
        level3: isDark ? '#2C3A50' : '#F3F4F6',
        level4: isDark ? '#314056' : '#E5E7EB',
        level5: isDark ? '#36465C' : '#D1D5DB',
      },
    },
  };
}
