import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Searchbar, Text } from 'react-native-paper';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { listExercises } from '@/database/repositories/exercises-repository';
import { EXERCISE_CATEGORY_LABEL } from '@/domain/exercises/constants';
import type { Exercise } from '@/domain/exercises/schemas';
import { addExerciseToSession } from '@/features/workout/add-exercise-to-session';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { errorMessage } from '@/utils/error-message';
import { appHref, oneParam } from '@/utils/route-params';

/** Выбор упражнения из справочника для активной (свободной) сессии. */
export default function AddExerciseToWorkoutScreen() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const sessionId = oneParam(params.sessionId);

  const [query, setQuery] = useState('');
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const rows = await listExercises(db, {
      includeArchived: false,
      nameQuery: query,
    });
    setExercises(rows.filter((exercise) => exercise.loadKind === 'strength' && !exercise.isArchived));
  }, [db, query]);

  useFocusEffect(
    useCallback(() => {
      void load().catch((error: unknown) => setMessage(errorMessage(error)));
    }, [load]),
  );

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

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ title: 'Добавить упражнение' }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Searchbar
          placeholder="Поиск по названию"
          value={query}
          onChangeText={setQuery}
          style={{ backgroundColor: palette.card }}
          inputStyle={{ color: palette.text }}
        />
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          Выберите упражнение из справочника. Кардио будет доступно в итерации 4.3.
        </Text>
        {message ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {message}
          </Text>
        ) : null}
        {exercises.length === 0 ? (
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            Ничего не найдено.
          </Text>
        ) : null}
        {exercises.map((exercise) => (
          <Pressable
            key={exercise.id}
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void selectExercise(exercise)}
            style={[styles.row, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text variant="titleSmall" style={{ color: palette.text }}>
              {exercise.name}
            </Text>
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {EXERCISE_CATEGORY_LABEL[exercise.category]}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 10, paddingBottom: 40 },
  row: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 4,
    minHeight: 56,
  },
});
