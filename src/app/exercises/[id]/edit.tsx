import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExerciseForm } from '@/components/exercise-form';
import { getExercise } from '@/database/repositories/exercises-repository';
import type { Exercise } from '@/domain/exercises/schemas';
import {
  exerciseToDraft,
  saveExerciseDraft,
  type ExerciseDraft,
} from '@/features/exercises/exercise-draft';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { errorMessage } from '@/utils/error-message';
import { appHref, oneParam } from '@/utils/route-params';

export default function EditExerciseScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const exerciseId = oneParam(params.id);
  const [existing, setExisting] = useState<Exercise | null>(null);
  const [draft, setDraft] = useState<ExerciseDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    if (!exerciseId) {
      setMissing(true);
      return;
    }
    const exercise = await getExercise(db, exerciseId);
    setExisting(exercise);
    setDraft(exercise ? exerciseToDraft(exercise) : null);
    setMissing(exercise === null);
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

  async function save() {
    if (!draft || !existing) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await saveExerciseDraft(db, draft, existing);
      router.back();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ title: 'Изменение упражнения' }} />
      {draft ? <ExerciseForm draft={draft} onChange={setDraft} /> : (
        <Text variant="bodyLarge" style={{ color: message ? palette.error : palette.textMuted, padding: 16 }}>
          {message ?? (missing ? 'Упражнение не найдено.' : 'Загрузка…')}
        </Text>
      )}
      {draft ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          {exerciseId ? (
            <Button
              mode="outlined"
              onPress={() =>
                router.push(appHref(`/equipment/new?exerciseId=${exerciseId}&returnTo=back`))
              }>
              Создать тренажёр
            </Button>
          ) : null}
          {message ? (
            <Text variant="bodyMedium" style={{ color: palette.error }}>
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
