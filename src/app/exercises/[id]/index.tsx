import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Portal, Text } from 'react-native-paper';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { ExerciseIcon } from '@/components/exercise-icon';
import { PhotoGalleryEditor } from '@/components/photo-gallery-editor';
import {
  listEquipmentForExercise,
  linkExerciseEquipment,
  listEquipment,
  unlinkExerciseEquipment,
} from '@/database/repositories/equipment-repository';
import { listExercisePhotos } from '@/database/repositories/exercise-photos-repository';
import { getExercise, updateExercise } from '@/database/repositories/exercises-repository';
import type { Equipment } from '@/domain/equipment/schemas';
import {
  DUMBBELL_WEIGHT_MODE_LABEL,
  EXERCISE_CATEGORY_LABEL,
  LOAD_KIND_LABEL,
} from '@/domain/exercises/constants';
import type { Exercise } from '@/domain/exercises/schemas';
import type { ExercisePhoto } from '@/domain/media/schemas';
import { MUSCLE_GROUP_OPTIONS } from '@/domain/profile/constants';
import {
  assessExerciseDeletion,
  deleteUnusedExercise,
} from '@/features/catalog/catalog-entity-delete';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { nowIsoUtc } from '@/utils/datetime';
import { errorMessage } from '@/utils/error-message';
import { appHref, oneParam } from '@/utils/route-params';

export default function ExerciseDetailScreen() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const exerciseId = oneParam(params.id);
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [photos, setPhotos] = useState<ExercisePhoto[]>([]);
  const [linkOpen, setLinkOpen] = useState(false);
  const [available, setAvailable] = useState<Equipment[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    if (!exerciseId) {
      setMissing(true);
      return;
    }
    const current = await getExercise(db, exerciseId);
    setExercise(current);
    setMissing(current === null);
    setEquipment(current ? await listEquipmentForExercise(db, current.id) : []);
    setPhotos(current ? await listExercisePhotos(db, current.id) : []);
  }, [db, exerciseId]);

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

  async function patch(next: Exercise) {
    setMessage(null);
    try {
      await updateExercise(db, next);
      await load();
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  async function openLinkDialog() {
    if (!exercise) {
      return;
    }
    const rows = await listEquipment(db);
    const linked = new Set(equipment.map((item) => item.id));
    setAvailable(rows.filter((item) => !linked.has(item.id)));
    setLinkOpen(true);
  }

  async function link(equipmentId: string) {
    if (!exercise) {
      return;
    }
    try {
      await linkExerciseEquipment(db, {
        exerciseId: exercise.id,
        equipmentId,
        createdAt: nowIsoUtc(),
      });
      setLinkOpen(false);
      await load();
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  async function unlink(equipmentId: string) {
    if (!exercise) {
      return;
    }
    try {
      await unlinkExerciseEquipment(db, exercise.id, equipmentId);
      await load();
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  function confirmDelete() {
    if (!exercise) {
      return;
    }
    void (async () => {
      try {
        const assessment = await assessExerciseDeletion(db, exercise.id);
        if (!assessment.canDelete) {
          Alert.alert(
            'Удаление недоступно',
            `${assessment.reasons.join(' ')}\nМожно отправить упражнение в архив.`,
          );
          return;
        }
        Alert.alert(
          'Удалить упражнение?',
          `«${exercise.name}» будет удалено без восстановления. Связи с тренажёрами и фото тоже снимутся.`,
          [
            { text: 'Отмена', style: 'cancel' },
            {
              text: 'Удалить',
              style: 'destructive',
              onPress: () => {
                void (async () => {
                  try {
                    await deleteUnusedExercise(db, exercise.id);
                    router.back();
                  } catch (error) {
                    setMessage(errorMessage(error));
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

  if (missing || !exercise) {
    return (
      <View style={[styles.screen, { backgroundColor: palette.background }]}>
        <Stack.Screen options={{ title: 'Упражнение' }} />
        <Text variant="bodyLarge" style={{ color: message ? palette.error : palette.textMuted, padding: 16 }}>
          {message ?? (missing ? 'Упражнение не найдено.' : 'Загрузка…')}
        </Text>
      </View>
    );
  }

  const primary = exercise.muscles.find((muscle) => muscle.role === 'primary');
  const secondary = exercise.muscles.filter((muscle) => muscle.role === 'secondary');

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ title: exercise.name }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.titleRow}>
          <ExerciseIcon iconKey={exercise.iconKey} size={32} color={palette.primary} />
          <Text variant="headlineSmall" style={{ color: palette.text, flex: 1 }}>
            {exercise.name}
          </Text>
        </View>
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          {EXERCISE_CATEGORY_LABEL[exercise.category]} · {LOAD_KIND_LABEL[exercise.loadKind]}
          {exercise.isArchived ? ' · в архиве' : ''}
          {exercise.isFavorite ? ' · избранное' : ''}
        </Text>
        <PhotoGalleryEditor
          owner={{ kind: 'exercise', ownerId: exercise.id, photos }}
          onChanged={load}
        />
        {exercise.dumbbellWeightMode ? (
          <Text variant="bodyMedium" style={{ color: palette.text }}>
            {DUMBBELL_WEIGHT_MODE_LABEL[exercise.dumbbellWeightMode]}
          </Text>
        ) : null}
        <Text variant="bodyMedium" style={{ color: palette.text }}>
          {`Основная мышца: ${muscleLabel(primary?.muscleGroup)}`}
        </Text>
        {secondary.length > 0 ? (
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            {`Дополнительно: ${secondary.map((muscle) => muscleLabel(muscle.muscleGroup)).join(', ')}`}
          </Text>
        ) : null}
        {exercise.techniqueDescription ? (
          <Text variant="bodyMedium" style={{ color: palette.text }}>
            {exercise.techniqueDescription}
          </Text>
        ) : null}
        {exercise.techniqueNotes ? (
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            {exercise.techniqueNotes}
          </Text>
        ) : null}
        {exercise.recommendedRestSeconds !== null ? (
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            {`Отдых: ${exercise.recommendedRestSeconds} с`}
          </Text>
        ) : null}
        <Button mode="contained" onPress={() => router.push(appHref(`/exercises/${exercise.id}/edit`))}>
          Изменить
        </Button>
        <View style={styles.row}>
          <Button
            mode="outlined"
            onPress={() => void patch({ ...exercise, isFavorite: !exercise.isFavorite, updatedAt: nowIsoUtc() })}>
            {exercise.isFavorite ? 'Убрать из избранного' : 'В избранное'}
          </Button>
          <Button
            mode="outlined"
            onPress={() => void patch({ ...exercise, isArchived: !exercise.isArchived, updatedAt: nowIsoUtc() })}>
            {exercise.isArchived ? 'Вернуть из архива' : 'В архив'}
          </Button>
        </View>
        <Button mode="outlined" textColor={palette.error} onPress={confirmDelete}>
          Удалить упражнение
        </Button>
        <Text variant="titleMedium" style={{ color: palette.text }}>
          Тренажёры
        </Text>
        {equipment.length === 0 ? (
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            Пока не привязаны.
          </Text>
        ) : (
          equipment.map((item) => (
            <View key={item.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text variant="bodyLarge" style={{ color: palette.text }}>
                {item.name}
                {item.isArchived ? ' · в архиве' : ''}
              </Text>
              <View style={styles.row}>
                <Button compact onPress={() => router.push(appHref(`/equipment/${item.id}`))}>
                  Открыть
                </Button>
                <Button compact onPress={() => void unlink(item.id)}>
                  Отвязать
                </Button>
              </View>
            </View>
          ))
        )}
        <Button mode="outlined" onPress={() => void openLinkDialog()}>
          Привязать тренажёр
        </Button>
        <Button
          mode="contained"
          onPress={() =>
            router.push(appHref(`/equipment/new?exerciseId=${exercise.id}&returnTo=back`))
          }>
          Новый тренажёр
        </Button>
        {message ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {message}
          </Text>
        ) : null}
      </ScrollView>
      <Portal>
        <Dialog visible={linkOpen} onDismiss={() => setLinkOpen(false)}>
          <Dialog.Title>Выберите тренажёр</Dialog.Title>
          <Dialog.ScrollArea style={styles.dialogScroll}>
            <ScrollView contentContainerStyle={styles.dialogBody}>
              {available.length === 0 ? (
                <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                  Нет свободных тренажёров. Создайте новый.
                </Text>
              ) : (
                available.map((item) => (
                  <Button key={item.id} mode="outlined" onPress={() => void link(item.id)}>
                    {item.name}
                  </Button>
                ))
              )}
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button
              onPress={() => {
                setLinkOpen(false);
                router.push(appHref(`/equipment/new?exerciseId=${exercise.id}&returnTo=back`));
              }}>
              Создать тренажёр
            </Button>
            <Button onPress={() => setLinkOpen(false)}>Закрыть</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

function muscleLabel(id: string | undefined): string {
  return MUSCLE_GROUP_OPTIONS.find((option) => option.id === id)?.label ?? 'не выбрана';
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    gap: 12,
    padding: 16,
    paddingBottom: 32,
  },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
    padding: 12,
  },
  dialogScroll: {
    maxHeight: 360,
    paddingHorizontal: 0,
  },
  dialogBody: {
    gap: 8,
    paddingHorizontal: 24,
  },
});
