import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExerciseForm } from '@/components/exercise-form';
import { linkExerciseEquipment } from '@/database/repositories/equipment-repository';
import {
  createEmptyExerciseDraft,
  saveExerciseDraft,
  type ExerciseDraft,
} from '@/features/exercises/exercise-draft';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useCatalogCreateBridgeStore } from '@/stores/catalog-create-bridge-store';
import type { ExercisePickerScenario } from '@/stores/exercise-picker-store';
import { nowIsoUtc } from '@/utils/datetime';
import { errorMessage } from '@/utils/error-message';
import { appHref, oneParam } from '@/utils/route-params';

function resolveScenario(raw: string | null): ExercisePickerScenario | null {
  if (
    raw === 'directory' ||
    raw === 'program_add' ||
    raw === 'session_add' ||
    raw === 'session_replace'
  ) {
    return raw;
  }
  return null;
}

export default function NewExerciseScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();
  const params = useLocalSearchParams<{
    returnTo?: string | string[];
    namePrefill?: string | string[];
    scenario?: string | string[];
    autoSelect?: string | string[];
  }>();
  const returnToBack = oneParam(params.returnTo) === 'back';
  const namePrefill = oneParam(params.namePrefill) ?? '';
  const scenario = resolveScenario(oneParam(params.scenario));
  const autoSelect = oneParam(params.autoSelect) === '1';
  const markExerciseCreated = useCatalogCreateBridgeStore((state) => state.markExerciseCreated);
  const takeLastCreatedEquipmentId = useCatalogCreateBridgeStore(
    (state) => state.takeLastCreatedEquipmentId,
  );

  const [draft, setDraft] = useState<ExerciseDraft>(() => {
    const empty = createEmptyExerciseDraft();
    return namePrefill ? { ...empty, name: namePrefill } : empty;
  });
  const [pendingEquipmentIds, setPendingEquipmentIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [awaitingEquipment, setAwaitingEquipment] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!awaitingEquipment) {
        return;
      }
      const equipmentId = takeLastCreatedEquipmentId();
      setAwaitingEquipment(false);
      if (equipmentId) {
        setPendingEquipmentIds((current) =>
          current.includes(equipmentId) ? current : [...current, equipmentId],
        );
      }
    }, [awaitingEquipment, takeLastCreatedEquipmentId]),
  );

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const exercise = await saveExerciseDraft(db, draft, null);
      const now = nowIsoUtc();
      for (const equipmentId of pendingEquipmentIds) {
        await linkExerciseEquipment(db, {
          exerciseId: exercise.id,
          equipmentId,
          createdAt: now,
        });
      }
      if (returnToBack) {
        markExerciseCreated(exercise.id, {
          autoSelectScenario: autoSelect ? scenario : null,
        });
        router.back();
        return;
      }
      router.replace(appHref(`/exercises/${exercise.id}`));
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function openCreateEquipment() {
    setAwaitingEquipment(true);
    router.push(appHref('/equipment/new?returnTo=back'));
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ title: 'Новое упражнение' }} />
      <ExerciseForm draft={draft} onChange={setDraft} />
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Text variant="titleSmall" style={{ color: palette.text }}>
          Тренажёры
        </Text>
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          {pendingEquipmentIds.length > 0
            ? `Будет привязано после сохранения: ${pendingEquipmentIds.length}`
            : 'Можно создать тренажёр сейчас — он привяжется при сохранении упражнения.'}
        </Text>
        <Button mode="outlined" onPress={openCreateEquipment}>
          Создать тренажёр
        </Button>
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
