import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EquipmentForm } from '@/components/equipment-form';
import { PhotoGalleryEditor } from '@/components/photo-gallery-editor';
import { listEquipmentPhotos } from '@/database/repositories/equipment-photos-repository';
import { getEquipment } from '@/database/repositories/equipment-repository';
import type { Equipment } from '@/domain/equipment/schemas';
import type { EquipmentPhoto } from '@/domain/media/schemas';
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
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const equipmentId = oneParam(params.id);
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
          <Button mode="contained" loading={busy} disabled={busy} onPress={() => void save()}>
            Сохранить
          </Button>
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
