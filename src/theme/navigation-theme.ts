import { createNavigationTheme } from '@/theme/create-navigation-theme';
import { darkPalette } from '@/theme/palettes';

/** Тема навигации по умолчанию до загрузки настроек. */
export const navigationTheme = createNavigationTheme(darkPalette, true);
