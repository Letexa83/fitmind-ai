import { createPaperTheme } from '@/theme/create-paper-theme';
import { darkPalette } from '@/theme/palettes';

/** Тема по умолчанию до загрузки настроек. */
export const paperTheme = createPaperTheme(darkPalette, true);
