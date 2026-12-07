import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Portal, Text } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { listEquipmentForExercise } from '@/database/repositories/equipment-repository';
import type { Equipment } from '@/domain/equipment/schemas';
import { changeWorkoutItemEquipment } from '@/features/workout/replace-and-skip';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useCatalogCreateBridgeStore } from '@/stores/catalog-create-bridge-store';
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';

type SessionEquipmentActionsProps = {
  workoutItemId: string;
  exerciseId: string;
  equipmentId: string | null;
  equipmentName: string | null;
  enabled: boolean;
  onChanged: () => void;
};

/** Выбор / создание фактического тренажёра в открытой силовой сессии. */
export function SessionEquipmentActions({
  workoutItemId,
  exerciseId,
  equipmentId,
  equipmentName,
  enabled,
  onChanged,
}: SessionEquipmentActionsProps) {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const takeLastCreatedEquipmentId = useCatalogCreateBridgeStore(
    (state) => state.takeLastCreatedEquipmentId,
  );
  const [open, setOpen] = useState(false);
  const [awaitingCreate, setAwaitingCreate] = useState(false);
  const [items, setItems] = useState<Equipment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const linked = await listEquipmentForExercise(db, exerciseId);
    setItems(linked.filter((item) => !item.isArchived));
  }, [db, exerciseId]);

  useFocusEffect(
    useCallback(() => {
      if (!enabled || !awaitingCreate) {
        return;
      }
      const createdId = takeLastCreatedEquipmentId();
      setAwaitingCreate(false);
      if (!createdId) {
        return;
      }
      void (async () => {
        try {
          setBusy(true);
          await changeWorkoutItemEquipment(db, {
            workoutItemId,
            newEquipmentId: createdId,
          });
          await reload();
          onChanged();
        } catch (loadError) {
          setError(errorMessage(loadError));
        } finally {
          setBusy(false);
        }
      })();
    }, [
      enabled,
      awaitingCreate,
      takeLastCreatedEquipmentId,
      reload,
      db,
      workoutItemId,
      onChanged,
    ]),
  );

  async function selectEquipment(id: string) {
    setBusy(true);
    setError(null);
    try {
      await changeWorkoutItemEquipment(db, {
        workoutItemId,
        newEquipmentId: id,
      });
      setOpen(false);
      onChanged();
    } catch (selectError) {
      setError(errorMessage(selectError));
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) {
    return equipmentName ? (
      <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
        {equipmentName}
      </Text>
    ) : null;
  }

  return (
    <View style={styles.wrap}>
      <Text variant="bodyMedium" style={{ color: palette.textMuted, flex: 1 }}>
        {equipmentName ? `Тренажёр: ${equipmentName}` : 'Тренажёр не выбран'}
      </Text>
      <Button
        compact
        mode="outlined"
        disabled={busy}
        onPress={() => {
          setError(null);
          void reload()
            .then(() => setOpen(true))
            .catch((loadError: unknown) => setError(errorMessage(loadError)));
        }}>
        Выбрать
      </Button>
      <Portal>
        <Dialog visible={open} onDismiss={() => setOpen(false)}>
          <Dialog.Title>Тренажёр</Dialog.Title>
          <Dialog.ScrollArea style={styles.scroll}>
            <ScrollView contentContainerStyle={styles.body}>
              {items.length === 0 ? (
                <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                  К упражнению пока не привязан тренажёр.
                </Text>
              ) : (
                items.map((item) => (
                  <Button
                    key={item.id}
                    mode={item.id === equipmentId ? 'contained-tonal' : 'outlined'}
                    disabled={busy}
                    onPress={() => void selectEquipment(item.id)}>
                    {item.name}
                  </Button>
                ))
              )}
              {error ? (
                <Text variant="bodyMedium" style={{ color: palette.error }}>
                  {error}
                </Text>
              ) : null}
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button
              onPress={() => {
                setOpen(false);
                setAwaitingCreate(true);
                router.push(
                  appHref(`/equipment/new?exerciseId=${exerciseId}&returnTo=back`),
                );
              }}>
              Создать тренажёр
            </Button>
            <Button onPress={() => setOpen(false)}>Закрыть</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scroll: { maxHeight: 280 },
  body: { gap: 8, paddingVertical: 8 },
});
