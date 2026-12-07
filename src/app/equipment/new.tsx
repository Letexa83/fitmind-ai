import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EquipmentForm } from '@/components/equipment-form';
import { linkExerciseEquipment } from '@/database/repositories/equipment-repository';
import {
  createEmptyEquipmentDraft,
  saveEquipmentDraft,
  type EquipmentDraft,
} from '@/features/equipment/equipment-draft';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useCatalogCreateBridgeStore } from '@/stores/catalog-create-bridge-store';
import { nowIsoUtc } from '@/utils/datetime';
import { errorMessage } from '@/utils/error-message';
import { appHref, oneParam } from '@/utils/route-params';

export default function NewEquipmentScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();
  const params = useLocalSearchParams<{
    exerciseId?: string | string[];
    returnTo?: string | string[];
  }>();
  const exerciseId = oneParam(params.exerciseId);
  const returnToBack = oneParam(params.returnTo) === 'back';
  const markEquipmentCreated = useCatalogCreateBridgeStore((state) => state.markEquipmentCreated);
  const [draft, setDraft] = useState<EquipmentDraft>(createEmptyEquipmentDraft);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const equipment = await saveEquipmentDraft(db, draft, null);
      if (exerciseId) {
        await linkExerciseEquipment(db, {
          exerciseId,
          equipmentId: equipment.id,
          createdAt: nowIsoUtc(),
        });
      }
      markEquipmentCreated(equipment.id);
      // Деталь — чтобы при необходимости добавить фото, затем «Готово» вернёт в стек.
      const detail =
        returnToBack
          ? `/equipment/${equipment.id}?returnTo=back`
          : `/equipment/${equipment.id}`;
      router.replace(appHref(detail));
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ title: 'Новый тренажёр' }} />
      <EquipmentForm draft={draft} onChange={setDraft} />
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          Поле «Зал» — текстовая подпись места. Отдельный справочник мест пока не поддерживается.
        </Text>
        {message ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {message}
          </Text>
        ) : null}
        <Button mode="contained" loading={busy} disabled={busy} onPress={() => void save()}>
          Сохранить
        </Button>
      </View>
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
