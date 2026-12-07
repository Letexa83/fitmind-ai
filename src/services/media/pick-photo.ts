import * as ImagePicker from 'expo-image-picker';

export type PhotoPickSource = 'camera' | 'library';

export type PhotoPickResult =
  | { status: 'cancelled' }
  | { status: 'denied'; message: string }
  | { status: 'picked'; uri: string };

async function ensurePermission(source: PhotoPickSource): Promise<PhotoPickResult | null> {
  if (source === 'camera') {
    const current = await ImagePicker.getCameraPermissionsAsync();
    const granted =
      current.granted || (await ImagePicker.requestCameraPermissionsAsync()).granted;
    if (!granted) {
      return {
        status: 'denied',
        message: 'Нет доступа к камере. Разрешите камеру в настройках Android.',
      };
    }
    return null;
  }

  const current = await ImagePicker.getMediaLibraryPermissionsAsync();
  const granted =
    current.granted || (await ImagePicker.requestMediaLibraryPermissionsAsync()).granted;
  if (!granted) {
    return {
      status: 'denied',
      message: 'Нет доступа к галерее. Разрешите фото в настройках Android.',
    };
  }
  return null;
}

export async function pickPhoto(source: PhotoPickSource): Promise<PhotoPickResult> {
  const permissionError = await ensurePermission(source);
  if (permissionError) {
    return permissionError;
  }

  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          allowsEditing: false,
          quality: 1,
          exif: false,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: false,
          quality: 1,
          exif: false,
          selectionLimit: 1,
        });

  if (result.canceled || !result.assets[0]?.uri) {
    return { status: 'cancelled' };
  }

  return { status: 'picked', uri: result.assets[0].uri };
}
