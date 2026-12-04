export const darkPalette = {
  background: '#111827',
  card: '#1F2937',
  primary: '#2563EB',
  ai: '#A78BFA',
  success: '#22C55E',
  warning: '#F59E0B',
  error: '#EF4444',
  text: '#F9FAFB',
  textMuted: '#9CA3AF',
  border: '#374151',
  onPrimary: '#FFFFFF',
} as const;

export const lightPalette = {
  background: '#F3F4F6',
  card: '#FFFFFF',
  primary: '#2563EB',
  ai: '#7C3AED',
  success: '#16A34A',
  warning: '#D97706',
  error: '#DC2626',
  text: '#111827',
  textMuted: '#6B7280',
  border: '#D1D5DB',
  onPrimary: '#FFFFFF',
} as const;

export type AppPalette = typeof darkPalette | typeof lightPalette;

/** Совместимость со старыми импортами: по умолчанию тёмная палитра. */
export const palette = darkPalette;
