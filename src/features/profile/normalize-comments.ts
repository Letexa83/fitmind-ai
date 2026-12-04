/**
 * Пустой текст для ИИ и ограничений храним как null:
 * «не указано», а не пустая строка, которую модель может перепутать с ответом.
 * В SQLite NOT NULL-колонках null записывается как ''.
 */
export function normalizeOptionalComment(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function commentToDb(value: string | null | undefined): string {
  return normalizeOptionalComment(value) ?? '';
}

export function commentFromDb(value: string | null | undefined): string | null {
  return normalizeOptionalComment(value);
}
