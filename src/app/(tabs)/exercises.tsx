import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, IconButton, Searchbar, Text } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { listExercises, updateExercise } from '@/database/repositories/exercises-repository';
import { EXERCISE_CATEGORY_LABEL } from '@/domain/exercises/constants';
import type { Exercise } from '@/domain/exercises/schemas';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';

type ExerciseFilter = 'all' | 'favorites' | 'archived';

export default function ExercisesScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ExerciseFilter>('all');
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const rows = await listExercises(db, {
      includeArchived: filter === 'archived',
      favoritesOnly: filter === 'favorites',
      nameQuery: query,
    });
    setExercises(filter === 'archived' ? rows.filter((exercise) => exercise.isArchived) : rows);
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
    <View style={[styles.screen, { backgroundColor: palette.background, paddingTop: insets.top + 8 }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text variant="headlineSmall" style={{ color: palette.text }}>
          Упражнения
        </Text>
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
        {exercises.map((exercise) => (
          <View
            key={exercise.id}
            style={[styles.row, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Pressable
              accessibilityRole="button"
              style={styles.rowText}
              onPress={() => router.push(appHref(`/exercises/${exercise.id}`))}>
              <Text variant="titleSmall" style={{ color: palette.text }}>
                {exercise.name}
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                {EXERCISE_CATEGORY_LABEL[exercise.category]}
                {exercise.isArchived ? ' · в архиве' : ''}
              </Text>
            </Pressable>
            <IconButton
              accessibilityLabel={exercise.isFavorite ? 'Убрать из избранного' : 'В избранное'}
              icon={exercise.isFavorite ? 'star' : 'star-outline'}
              iconColor={exercise.isFavorite ? palette.warning : palette.textMuted}
              onPress={() => void toggleFavorite(exercise)}
            />
          </View>
        ))}
        {message ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {message}
          </Text>
        ) : null}
      </ScrollView>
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
  screen: {
    flex: 1,
  },
  content: {
    gap: 12,
    paddingBottom: 24,
    paddingHorizontal: 16,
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
    paddingLeft: 12,
  },
  rowText: {
    flex: 1,
    gap: 2,
    paddingVertical: 10,
  },
});
