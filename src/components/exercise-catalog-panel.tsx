import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, IconButton, Searchbar, Text } from 'react-native-paper';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { ExerciseIcon } from '@/components/exercise-icon';
import { getPrimaryExercisePhoto } from '@/database/repositories/exercise-photos-repository';
import { listExercises, updateExercise } from '@/database/repositories/exercises-repository';
import { EXERCISE_CATEGORY_LABEL } from '@/domain/exercises/constants';
import type { Exercise } from '@/domain/exercises/schemas';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { resolvePhotoUri } from '@/services/media/photo-service';
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';

type ExerciseFilter = 'all' | 'favorites' | 'archived' | 'with_photos';

export function ExerciseCatalogPanel() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ExerciseFilter>('all');
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [thumbById, setThumbById] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const rows = await listExercises(db, {
      includeArchived: filter === 'archived',
      favoritesOnly: filter === 'favorites',
      withPhotosOnly: filter === 'with_photos',
      nameQuery: query,
    });
    const visible =
      filter === 'archived' ? rows.filter((exercise) => exercise.isArchived) : rows;
    setExercises(visible);
    const thumbs: Record<string, string> = {};
    await Promise.all(
      visible.map(async (exercise) => {
        const primary = await getPrimaryExercisePhoto(db, exercise.id);
        if (primary) {
          thumbs[exercise.id] = primary.relativePath;
        }
      }),
    );
    setThumbById(thumbs);
    setMessage(null);
  }, [db, filter, query]);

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

  async function toggleFavorite(exercise: Exercise) {
    try {
      await updateExercise(db, {
        ...exercise,
        isFavorite: !exercise.isFavorite,
        updatedAt: new Date().toISOString(),
      });
      await load();
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  return (
    <View style={styles.block}>
      <Searchbar
        placeholder="Поиск"
        value={query}
        onChangeText={setQuery}
        style={{ backgroundColor: palette.card }}
        inputStyle={{ color: palette.text }}
      />
      <View style={styles.filters}>
        <FilterChip label="Все" selected={filter === 'all'} onPress={() => setFilter('all')} />
        <FilterChip
          label="Избранные"
          selected={filter === 'favorites'}
          onPress={() => setFilter('favorites')}
        />
        <FilterChip
          label="С фото"
          selected={filter === 'with_photos'}
          onPress={() => setFilter('with_photos')}
        />
        <FilterChip
          label="Архив"
          selected={filter === 'archived'}
          onPress={() => setFilter('archived')}
        />
      </View>
      <Button mode="contained" onPress={() => router.push(appHref('/exercises/new'))}>
        Новое упражнение
      </Button>
      {exercises.length === 0 ? (
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Ничего не найдено.
        </Text>
      ) : null}
      {exercises.map((exercise) => {
        const thumb = thumbById[exercise.id];
        return (
          <View
            key={exercise.id}
            style={[styles.row, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Pressable
              accessibilityRole="button"
              style={styles.rowText}
              onPress={() => router.push(appHref(`/exercises/${exercise.id}`))}>
              {thumb ? (
                <Image
                  source={{ uri: resolvePhotoUri(thumb) }}
                  style={styles.thumb}
                  contentFit="cover"
                />
              ) : (
                <View style={[styles.thumb, styles.iconThumb, { backgroundColor: palette.background }]}>
                  <ExerciseIcon iconKey={exercise.iconKey} size={22} color={palette.primary} />
                </View>
              )}
              <View style={styles.meta}>
                <Text variant="titleSmall" style={{ color: palette.text }}>
                  {exercise.name}
                </Text>
                <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                  {EXERCISE_CATEGORY_LABEL[exercise.category]}
                  {exercise.isArchived ? ' · в архиве' : ''}
                </Text>
              </View>
            </Pressable>
            <IconButton
              accessibilityLabel={exercise.isFavorite ? 'Убрать из избранного' : 'В избранное'}
              icon={exercise.isFavorite ? 'star' : 'star-outline'}
              iconColor={exercise.isFavorite ? palette.warning : palette.textMuted}
              onPress={() => void toggleFavorite(exercise)}
            />
          </View>
        );
      })}
      {message ? (
        <Text variant="bodyMedium" style={{ color: palette.error }}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Button
      compact
      mode={selected ? 'contained' : 'outlined'}
      accessibilityState={{ selected }}
      onPress={onPress}>
      {label}
    </Button>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 12,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  row: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    paddingLeft: 10,
    paddingVertical: 6,
  },
  rowText: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    minWidth: 0,
  },
  thumb: {
    borderRadius: 8,
    height: 44,
    width: 44,
  },
  iconThumb: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
});
