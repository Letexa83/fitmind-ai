import { DarkTheme, DefaultTheme, type Theme } from '@react-navigation/native';

import type { AppPalette } from '@/theme/palettes';

export function createNavigationTheme(palette: AppPalette, isDark: boolean): Theme {
  const base = isDark ? DarkTheme : DefaultTheme;

  return {
    ...base,
    colors: {
      ...base.colors,
      primary: palette.primary,
      background: palette.background,
      card: palette.card,
      text: palette.text,
      border: palette.border,
      notification: palette.ai,
    },
  };
}
