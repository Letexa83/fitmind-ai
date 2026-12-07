import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  copyAsync,
  deleteAsync,
  getInfoAsync,
} from 'expo-file-system/legacy';

import { joinDocumentUri, sanitizePhotoRelativePath } from '@/services/media/photo-paths';

export const PHOTO_MAX_LONG_SIDE = 1600;
export const PHOTO_JPEG_QUALITY = 0.8;

export type ProcessedPhotoFile = {
  relativePath: string;
  absoluteUri: string;
  width: number;
  height: number;
};

/**
 * JPEG ≤1600 по длинной стороне, качество 0.8.
 * Повторное кодирование убирает EXIF/геоданные исходника.
 */
export async function processAndStorePhoto(input: {
  sourceUri: string;
  documentDirectory: string;
  relativePath: string;
}): Promise<ProcessedPhotoFile> {
  const relativePath = sanitizePhotoRelativePath(input.relativePath);
  if (!input.documentDirectory) {
    throw new Error('Каталог приложения недоступен.');
  }

  const absoluteUri = joinDocumentUri(input.documentDirectory, relativePath);
  const parent = absoluteUri.slice(0, absoluteUri.lastIndexOf('/') + 1);

  const parentInfo = await getInfoAsync(parent);
  if (!parentInfo.exists) {
    const { makeDirectoryAsync } = await import('expo-file-system/legacy');
    await makeDirectoryAsync(parent, { intermediates: true });
  }

  const context = ImageManipulator.manipulate(input.sourceUri, {
    maxWidth: PHOTO_MAX_LONG_SIDE,
    maxHeight: PHOTO_MAX_LONG_SIDE,
  });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({
    compress: PHOTO_JPEG_QUALITY,
    format: SaveFormat.JPEG,
  });

  try {
    await copyAsync({ from: saved.uri, to: absoluteUri });
  } finally {
    if (saved.uri !== absoluteUri) {
      await deleteAsync(saved.uri, { idempotent: true }).catch(() => undefined);
    }
  }

  return {
    relativePath,
    absoluteUri,
    width: saved.width,
    height: saved.height,
  };
}

export async function deleteStoredPhotoFile(input: {
  documentDirectory: string;
  relativePath: string;
}): Promise<void> {
  const absoluteUri = joinDocumentUri(input.documentDirectory, input.relativePath);
  await deleteAsync(absoluteUri, { idempotent: true });
}

export async function photoFileExists(input: {
  documentDirectory: string;
  relativePath: string;
}): Promise<boolean> {
  try {
    const absoluteUri = joinDocumentUri(input.documentDirectory, input.relativePath);
    const info = await getInfoAsync(absoluteUri);
    return info.exists && !info.isDirectory;
  } catch {
    return false;
  }
}
