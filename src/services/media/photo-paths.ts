const PHOTOS_ROOT_SEGMENT = 'photos';

export function photosRootRelative(): string {
  return PHOTOS_ROOT_SEGMENT;
}

export function exercisePhotoRelativePath(exerciseId: string, photoId: string): string {
  return `${PHOTOS_ROOT_SEGMENT}/exercises/${exerciseId}/${photoId}.jpg`;
}

export function equipmentPhotoRelativePath(equipmentId: string, photoId: string): string {
  return `${PHOTOS_ROOT_SEGMENT}/equipment/${equipmentId}/${photoId}.jpg`;
}

/**
 * Нормализует и проверяет относительный путь внутри каталога photos/.
 * Запрещает выход за пределы и абсолютные URI.
 */
export function sanitizePhotoRelativePath(relativePath: string): string {
  const trimmed = relativePath.trim().replace(/\\/g, '/');
  if (!trimmed) {
    throw new Error('Путь к фотографии пуст.');
  }
  if (trimmed.includes('://') || trimmed.startsWith('/') || /^[a-zA-Z]:/.test(trimmed)) {
    throw new Error('Недопустимый абсолютный путь к фотографии.');
  }
  const parts = trimmed.split('/').filter((part) => part.length > 0);
  if (parts.some((part) => part === '.' || part === '..')) {
    throw new Error('Путь к фотографии содержит недопустимые сегменты.');
  }
  if (parts[0] !== PHOTOS_ROOT_SEGMENT) {
    throw new Error('Фотография должна храниться в каталоге photos/.');
  }
  if (parts.length < 3) {
    throw new Error('Относительный путь к фотографии слишком короткий.');
  }
  return parts.join('/');
}

export function joinDocumentUri(documentDirectory: string, relativePath: string): string {
  const safe = sanitizePhotoRelativePath(relativePath);
  const base = documentDirectory.endsWith('/') ? documentDirectory : `${documentDirectory}/`;
  return `${base}${safe}`;
}
