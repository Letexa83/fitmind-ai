import type { Href } from 'expo-router';

/** Путь к новому экрану. Типы маршрутов обновляются при запуске Expo. */
export function appHref(path: string): Href {
  return path as Href;
}

export function oneParam(value: string | string[] | undefined): string | null {
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === 'string' && value[0].length > 0) {
    return value[0];
  }
  return null;
}
