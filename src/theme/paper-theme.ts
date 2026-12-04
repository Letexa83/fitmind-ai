import { MD3DarkTheme, type MD3Theme } from 'react-native-paper';

import { palette } from '@/theme/palette';

export const paperTheme: MD3Theme = {
  ...MD3DarkTheme,
  dark: true,
  colors: {
    ...MD3DarkTheme.colors,
    primary: palette.primary,
    onPrimary: palette.onPrimary,
    primaryContainer: '#1E3A8A',
    onPrimaryContainer: '#DBEAFE',
    secondary: palette.ai,
    onSecondary: '#1F1147',
    secondaryContainer: '#4C1D95',
    onSecondaryContainer: '#EDE9FE',
    background: palette.background,
    onBackground: palette.text,
    surface: palette.card,
    onSurface: palette.text,
    surfaceVariant: '#374151',
    onSurfaceVariant: palette.textMuted,
    outline: palette.border,
    outlineVariant: palette.border,
    error: palette.error,
    onError: palette.onPrimary,
    elevation: {
      ...MD3DarkTheme.colors.elevation,
      level0: palette.background,
      level1: palette.card,
      level2: '#273449',
      level3: '#2C3A50',
      level4: '#314056',
      level5: '#36465C',
    },
  },
};
