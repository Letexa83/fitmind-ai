import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EquipmentForm } from '@/components/equipment-form';
import { PhotoGalleryEditor } from '@/components/photo-gallery-editor';
import { listEquipmentPhotos } from '@/database/repositories/equipment-photos-repository';
import { getEquipment } from '@/database/repositories/equipment-repository';
import type { Equipment } from '@/domain/equipment/schemas';
import type { EquipmentPhoto } from '@/domain/media/schemas';
import {
  assessEquipmentDeletion,
  deleteUnusedEquipment,
} from '@/features/catalog/catalog-entity-delete';
import {
  equipmentToDraft,
  saveEquipmentDraft,
  type EquipmentDraft,
} from '@/features/equipment/equipment-draft';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { errorMessage } from '@/utils/error-message';
import { oneParam } from '@/utils/route-params';

export default function EquipmentDetailScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();
  const params = useLocalSearchParams<{ id?: string | string[]; returnTo?: string | string[] }>();
  const equipmentId = oneParam(params.id);
  const returnToBack = oneParam(params.returnTo) === 'back';
  const [existing, setExisting] = useState<Equipment | null>(null);
  const [draft, setDraft] = useState<EquipmentDraft | null>(null);
  const [photos, setPhotos] = useState<EquipmentPhoto[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    if (!equipmentId) {
      setMissing(true);
      return;
    }
    const equipment = await getEquipment(db, equipmentId);
    setExisting(equipment);
    setDraft(equipment ? equipmentToDraft(equipment) : null);
    setPhotos(equipment ? await listEquipmentPhotos(db, equipment.id) : []);
    setMissing(equipment === null);
  }, [db, equipmentId]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void load().catch((error: unknown) => {
        if (!cancelled) {
          setMessage(errorMessage(error));
        }
      });
      return () => {
        cancelled = true;
      };
    }, [load]),
  );

  async function save() {
    if (!draft || !existing) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const saved = await saveEquipmentDraft(db, draft, existing);
      setExisting(saved);
      setDraft(equipmentToDraft(saved));
      setMessage('Сохранено.');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete() {
    if (!existing) {
      return;
    }
    void (async () => {
      try {
        const assessment = await assessEquipmentDeletion(db, existing.id);
        if (!assessment.canDelete) {
          Alert.alert(
            'Удаление недоступно',
            `${assessment.reasons.join(' ')}\nМожно отправить тренажёр в архив.`,
          );
          return;
        }
        const linkHint =
          assessment.exerciseLinkCount > 0
            ? ` Связи с упражнениями (${assessment.exerciseLinkCount}) снимутся.`
            : '';
        Alert.alert(
          'Удалить тренажёр?',
          `«${existing.name}» будет удалён без восстановления.${linkHint}`,
          [
            { text: 'Отмена', style: 'cancel' },
            {
              text: 'Удалить',
              style: 'destructive',
              onPress: () => {
                void (async () => {
                  setBusy(true);
                  setMessage(null);
                  try {
                    await deleteUnusedEquipment(db, existing.id);
                    router.back();
                  } catch (error) {
                    setMessage(errorMessage(error));
                  } finally {
                    setBusy(false);
                  }
                })();
              },
            },
          ],
        );
      } catch (error) {
        setMessage(errorMessage(error));
      }
    })();
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ title: existing?.name ?? 'Тренажёр' }} />
      {draft && existing ? (
        <EquipmentForm
          draft={draft}
          onChange={setDraft}
          showArchive
          header={
            <PhotoGalleryEditor
              owner={{ kind: 'equipment', ownerId: existing.id, photos }}
              onChanged={load}
            />
          }
        />
      ) : (
        <Text variant="bodyLarge" style={{ color: message ? palette.error : palette.textMuted, padding: 16 }}>
          {message ?? (missing ? 'Тренажёр не найден.' : 'Загрузка…')}
        </Text>
      )}
      {draft ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          {message ? (
            <Text variant="bodyMedium" style={{ color: message === 'Сохранено.' ? palette.success : palette.error }}>
              {message}
            </Text>
          ) : null}
          {returnToBack ? (
            <Button mode="contained" onPress={() => router.back()}>
              Готово
            </Button>
          ) : null}
          <Button
            mode={returnToBack ? 'outlined' : 'contained'}
            loading={busy}
            disabled={busy}
            onPress={() => void save()}>
            Сохранить
          </Button>
          {!returnToBack ? (
            <Button
              mode="outlined"
              textColor={palette.error}
              disabled={busy}
              onPress={confirmDelete}>
              Удалить тренажёр
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  footer: {
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
});
