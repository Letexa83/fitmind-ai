import { DarkTheme, type Theme } from '@react-navigation/native';

import { palette } from '@/theme/palette';

export const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: palette.primary,
    background: palette.background,
    card: palette.card,
    text: palette.text,
    border: palette.border,
    notification: palette.ai,
  },
};
