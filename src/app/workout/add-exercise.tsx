import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Searchbar, Text } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { listExercises } from '@/database/repositories/exercises-repository';
import {
  EXERCISE_CATEGORY_LABEL,
  LOAD_KIND_LABEL,
  isCardioLoadKind,
  type ExerciseCategory,
  type LoadKind,
} from '@/domain/exercises/constants';
import type { Exercise } from '@/domain/exercises/schemas';
import { addExerciseToSession } from '@/features/workout/add-exercise-to-session';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { errorMessage } from '@/utils/error-message';
import { appHref, oneParam } from '@/utils/route-params';

type FilterKind = 'all' | 'strength' | 'cardio';

function exerciseIcon(
  loadKind: LoadKind,
  category: ExerciseCategory,
): keyof typeof MaterialCommunityIcons.glyphMap {
  if (loadKind === 'swimming') {
    return 'waves';
  }
  if (loadKind === 'bike') {
    return 'bike';
  }
  if (loadKind === 'treadmill') {
    return 'shoe-print';
  }
  if (category === 'machines') {
    return 'weight-lifter';
  }
  if (category === 'barbell') {
    return 'weight';
  }
  if (category === 'bodyweight') {
    return 'human';
  }
  if (category === 'cables') {
    return 'transit-connection-variant';
  }
  return 'dumbbell';
}

/** Выбор упражнения из справочника для активной сессии. */
export default function AddExerciseToWorkoutScreen() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const sessionId = oneParam(params.sessionId);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKind>('all');
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const rows = await listExercises(db, {
      includeArchived: false,
      nameQuery: query,
    });
    const supported = rows.filter(
      (exercise) =>
        !exercise.isArchived &&
        (exercise.loadKind === 'strength' || isCardioLoadKind(exercise.loadKind)),
    );
    setExercises(supported);
  }, [db, query]);

  useFocusEffect(
    useCallback(() => {
      void load().catch((error: unknown) => setMessage(errorMessage(error)));
    }, [load]),
  );

  const visible = useMemo(() => {
    if (filter === 'strength') {
      return exercises.filter((exercise) => exercise.loadKind === 'strength');
    }
    if (filter === 'cardio') {
      return exercises.filter((exercise) => isCardioLoadKind(exercise.loadKind));
    }
    return exercises;
  }, [exercises, filter]);

  async function selectExercise(exercise: Exercise) {
    if (!sessionId || busy) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await addExerciseToSession(db, { sessionId, exerciseId: exercise.id });
      router.replace(appHref(`/workout/${sessionId}`));
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const filters: { id: FilterKind; label: string }[] = [
    { id: 'all', label: 'Все' },
    { id: 'strength', label: 'Силовые' },
    { id: 'cardio', label: 'Кардио' },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ title: 'Добавить упражнение' }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Searchbar
          placeholder="Поиск упражнения"
          value={query}
          onChangeText={setQuery}
          style={{ backgroundColor: palette.card }}
          inputStyle={{ color: palette.text }}
        />
        <View style={styles.filters}>
          {filters.map((item) => {
            const selected = filter === item.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => setFilter(item.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: palette.card,
                    borderColor: selected ? palette.primary : palette.border,
                  },
                ]}>
                <Text
                  variant="labelLarge"
                  style={{ color: selected ? palette.primary : palette.textMuted }}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {message ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {message}
          </Text>
        ) : null}
        {visible.length === 0 ? (
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            Ничего не найдено.
          </Text>
        ) : null}
        {visible.map((exercise) => {
          const iconColor = isCardioLoadKind(exercise.loadKind)
            ? palette.primary
            : palette.textMuted;
          return (
            <Pressable
              key={exercise.id}
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void selectExercise(exercise)}
              style={[
                styles.row,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}>
              <View style={styles.rowMain}>
                <MaterialCommunityIcons
                  name={exerciseIcon(exercise.loadKind, exercise.category)}
                  size={22}
                  color={iconColor}
                />
                <View style={styles.rowText}>
                  <Text variant="titleSmall" style={{ color: palette.text }}>
                    {exercise.name}
                  </Text>
                  <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                    {LOAD_KIND_LABEL[exercise.loadKind]} ·{' '}
                    {EXERCISE_CATEGORY_LABEL[exercise.category]}
                  </Text>
                </View>
              </View>
              <MaterialCommunityIcons name="plus" size={22} color={palette.primary} />
            </Pressable>
          );
        })}
        <Button mode="outlined" icon="plus" onPress={() => router.push(appHref('/exercises/new'))}>
          Создать упражнение
        </Button>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 10, paddingBottom: 40 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 40,
    justifyContent: 'center',
  },
  row: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 4,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowMain: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  rowText: { flex: 1, gap: 2 },
});
