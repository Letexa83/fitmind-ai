import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { Stack, router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExerciseForm } from '@/components/exercise-form';
import {
  createEmptyExerciseDraft,
  saveExerciseDraft,
  type ExerciseDraft,
} from '@/features/exercises/exercise-draft';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';

export default function NewExerciseScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();
  const [draft, setDraft] = useState<ExerciseDraft>(createEmptyExerciseDraft);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const exercise = await saveExerciseDraft(db, draft, null);
      router.replace(appHref(`/exercises/${exercise.id}`));
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ title: 'Новое упражнение' }} />
      <ExerciseForm draft={draft} onChange={setDraft} />
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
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
