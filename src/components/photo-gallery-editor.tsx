import { useCallback, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Button, Text } from 'react-native-paper';
import { Image } from 'expo-image';
import { useSQLiteContext } from 'expo-sqlite';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { pickPhoto } from '@/services/media/pick-photo';
import {
  addEquipmentPhotoFromUri,
  addExercisePhotoFromUri,
  checkPhotoAvailable,
  moveEquipmentPhoto,
  moveExercisePhoto,
  removeEquipmentPhoto,
  removeExercisePhoto,
  resolvePhotoUri,
  setEquipmentPhotoPrimary,
  setExercisePhotoPrimary,
  updateEquipmentPhotoCaption,
  updateExercisePhotoCaption,
} from '@/services/media/photo-service';
import type { EquipmentPhoto, ExercisePhoto } from '@/domain/media/schemas';
import { errorMessage } from '@/utils/error-message';

type PhotoOwner =
  | { kind: 'exercise'; ownerId: string; photos: ExercisePhoto[] }
  | { kind: 'equipment'; ownerId: string; photos: EquipmentPhoto[] };

type PhotoGalleryEditorProps = {
  owner: PhotoOwner;
  editable?: boolean;
  onChanged: () => Promise<void> | void;
};

type GalleryItem = {
  id: string;
  relativePath: string;
  caption: string | null;
  isPrimary: boolean;
};

export function PhotoGalleryEditor({
  owner,
  editable = true,
  onChanged,
}: PhotoGalleryEditorProps) {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [viewer, setViewer] = useState<GalleryItem | null>(null);
  const [captionDraft, setCaptionDraft] = useState('');
  const [missingIds, setMissingIds] = useState<Set<string>>(new Set());

  const photos: GalleryItem[] = owner.photos.map((photo) => ({
    id: photo.id,
    relativePath: photo.relativePath,
    caption: photo.caption,
    isPrimary: photo.isPrimary,
  }));

  const refreshMissing = useCallback(async (items: GalleryItem[]) => {
    const missing = new Set<string>();
    for (const item of items) {
      const ok = await checkPhotoAvailable(item.relativePath);
      if (!ok) {
        missing.add(item.id);
      }
    }
    setMissingIds(missing);
  }, []);

  const run = useCallback(
    async (action: () => Promise<void>) => {
      setBusy(true);
      setMessage(null);
      try {
        await action();
        await onChanged();
      } catch (error) {
        setMessage(errorMessage(error));
      } finally {
        setBusy(false);
      }
    },
    [onChanged],
  );

  async function addFrom(source: 'camera' | 'library') {
    const picked = await pickPhoto(source);
    if (picked.status === 'cancelled') {
      return;
    }
    if (picked.status === 'denied') {
      setMessage(picked.message);
      return;
    }
    await run(async () => {
      if (owner.kind === 'exercise') {
        await addExercisePhotoFromUri(db, {
          exerciseId: owner.ownerId,
          sourceUri: picked.uri,
        });
      } else {
        await addEquipmentPhotoFromUri(db, {
          equipmentId: owner.ownerId,
          sourceUri: picked.uri,
        });
      }
    });
  }

  function confirmDelete(photo: GalleryItem) {
    Alert.alert('Удалить фотографию?', 'Файл будет удалён с устройства.', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () => {
          void run(async () => {
            if (owner.kind === 'exercise') {
              await removeExercisePhoto(db, photo.id);
            } else {
              await removeEquipmentPhoto(db, photo.id);
            }
            if (viewer?.id === photo.id) {
              setViewer(null);
            }
          });
        },
      },
    ]);
  }

  return (
    <View style={styles.block}>
      <Text variant="titleMedium" style={{ color: palette.text }}>
        Фотографии
      </Text>
      {editable ? (
        <View style={styles.actions}>
          <Button compact mode="outlined" disabled={busy} onPress={() => void addFrom('camera')}>
            Камера
          </Button>
          <Button compact mode="outlined" disabled={busy} onPress={() => void addFrom('library')}>
            Галерея
          </Button>
        </View>
      ) : null}

      {photos.length === 0 ? (
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Пока нет фотографий.
        </Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {photos.map((photo) => {
            const missing = missingIds.has(photo.id);
            return (
              <Pressable
                key={photo.id}
                onPress={() => {
                  setViewer(photo);
                  setCaptionDraft(photo.caption ?? '');
                  void refreshMissing(photos);
                }}
                style={[styles.thumbWrap, { borderColor: photo.isPrimary ? palette.primary : palette.border }]}>
                {missing ? (
                  <View style={[styles.thumb, styles.missing, { backgroundColor: palette.card }]}>
                    <Text variant="labelSmall" style={{ color: palette.textMuted, textAlign: 'center' }}>
                      Файл недоступен
                    </Text>
                  </View>
                ) : (
                  <Image
                    source={{ uri: resolvePhotoUri(photo.relativePath) }}
                    style={styles.thumb}
                    contentFit="cover"
                    onError={() => setMissingIds((prev) => new Set(prev).add(photo.id))}
                  />
                )}
                {photo.isPrimary ? (
                  <Text variant="labelSmall" style={{ color: palette.primary }}>
                    Основная
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {message ? (
        <Text variant="bodyMedium" style={{ color: palette.error }}>
          {message}
        </Text>
      ) : null}

      <Modal visible={viewer !== null} animationType="fade" onRequestClose={() => setViewer(null)}>
        <View style={[styles.viewer, { backgroundColor: palette.background }]}>
          {viewer ? (
            <>
              {missingIds.has(viewer.id) ? (
                <View style={[styles.full, styles.missing, { backgroundColor: palette.card }]}>
                  <Text style={{ color: palette.textMuted }}>Файл фотографии недоступен.</Text>
                </View>
              ) : (
                <Image
                  source={{ uri: resolvePhotoUri(viewer.relativePath) }}
                  style={styles.full}
                  contentFit="contain"
                />
              )}
              {editable ? (
                <TextInput
                  value={captionDraft}
                  onChangeText={setCaptionDraft}
                  placeholder="Подпись"
                  placeholderTextColor={palette.textMuted}
                  style={[styles.caption, { color: palette.text, borderColor: palette.border }]}
                />
              ) : viewer.caption ? (
                <Text variant="bodyMedium" style={{ color: palette.text, paddingHorizontal: 16 }}>
                  {viewer.caption}
                </Text>
              ) : null}
              <View style={styles.viewerActions}>
                <Button mode="outlined" onPress={() => setViewer(null)}>
                  Закрыть
                </Button>
                {editable ? (
                  <>
                    <Button
                      mode="outlined"
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          if (owner.kind === 'exercise') {
                            await updateExercisePhotoCaption(db, viewer.id, captionDraft);
                          } else {
                            await updateEquipmentPhotoCaption(db, viewer.id, captionDraft);
                          }
                        })
                      }>
                      Сохранить подпись
                    </Button>
                    <Button
                      mode="outlined"
                      disabled={busy || viewer.isPrimary}
                      onPress={() =>
                        void run(async () => {
                          if (owner.kind === 'exercise') {
                            await setExercisePhotoPrimary(db, viewer.id);
                          } else {
                            await setEquipmentPhotoPrimary(db, viewer.id);
                          }
                        })
                      }>
                      Сделать основной
                    </Button>
                    <Button
                      mode="outlined"
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          if (owner.kind === 'exercise') {
                            await moveExercisePhoto(db, owner.ownerId, viewer.id, 'up');
                          } else {
                            await moveEquipmentPhoto(db, owner.ownerId, viewer.id, 'up');
                          }
                        })
                      }>
                      Выше
                    </Button>
                    <Button
                      mode="outlined"
                      disabled={busy}
                      onPress={() =>
                        void run(async () => {
                          if (owner.kind === 'exercise') {
                            await moveExercisePhoto(db, owner.ownerId, viewer.id, 'down');
                          } else {
                            await moveEquipmentPhoto(db, owner.ownerId, viewer.id, 'down');
                          }
                        })
                      }>
                      Ниже
                    </Button>
                    <Button mode="contained" buttonColor={palette.error} disabled={busy} onPress={() => confirmDelete(viewer)}>
                      Удалить
                    </Button>
                  </>
                ) : null}
              </View>
            </>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 10,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  row: {
    gap: 10,
    paddingVertical: 4,
  },
  thumbWrap: {
    borderRadius: 10,
    borderWidth: 2,
    gap: 4,
    padding: 4,
    width: 112,
  },
  thumb: {
    borderRadius: 8,
    height: 96,
    width: 100,
  },
  missing: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  viewer: {
    flex: 1,
    gap: 10,
    paddingTop: 48,
    paddingBottom: 16,
  },
  full: {
    flex: 1,
    marginHorizontal: 8,
  },
  caption: {
    borderRadius: 8,
    borderWidth: 1,
    marginHorizontal: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  viewerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
});
