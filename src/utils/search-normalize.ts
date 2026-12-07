/** Нормализация текста для поиска: trim, нижний регистр ru, ё→е, сжатие пробелов. */
export function normalizeSearch(value: string | null | undefined): string {
  return (value ?? '')
    .trim()
    .toLocaleLowerCase('ru-RU')
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ');
}

/** Токены запроса (пустые отбрасываются). */
export function searchTokens(query: string | null | undefined): string[] {
  const normalized = normalizeSearch(query);
  if (!normalized) {
    return [];
  }
  return normalized.split(' ').filter((token) => token.length > 0);
}
