import { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReadinessSurveyForm } from '@/components/workout/readiness-survey-form';
import {
  emptyReadinessDraft,
  type ReadinessDraft,
  type ReadinessPhase,
} from '@/domain/workout/readiness';
import {
  loadReadinessDraft,
  saveReadinessAnswers,
  skipReadinessPhase,
} from '@/features/workout/readiness-flow';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { errorMessage } from '@/utils/error-message';
import { appHref, oneParam } from '@/utils/route-params';

export default function WorkoutReadinessScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();
  const params = useLocalSearchParams<{
    sessionId?: string | string[];
    phase?: string | string[];
  }>();
  const sessionId = oneParam(params.sessionId);
  const phase = (oneParam(params.phase) === 'POST' ? 'POST' : 'PRE') as ReadinessPhase;

  const [draft, setDraft] = useState<ReadinessDraft>(emptyReadinessDraft());
  const [formKey, setFormKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!sessionId) {
        return;
      }
      void (async () => {
        try {
          const loaded = await loadReadinessDraft(db, sessionId, phase);
          setDraft(loaded.draft);
          setFormKey((value) => value + 1);
          setMessage(null);
        } catch (error) {
          setMessage(errorMessage(error));
        }
      })();
    }, [db, phase, sessionId]),
  );

  async function continueToSession(skip: boolean) {
    if (!sessionId) {
      return;
    }
    setBusy(true);
    try {
      if (skip) {
        await skipReadinessPhase(db, sessionId, phase);
      } else {
        await saveReadinessAnswers(db, { sessionId, phase, draft });
      }
      router.replace(appHref(`/workout/${sessionId}`));
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top + 56}>
      <Stack.Screen
        options={{
          title: phase === 'PRE' ? 'Перед тренировкой' : 'После тренировки',
        }}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Все ответы необязательны
        </Text>
        {message ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {message}
          </Text>
        ) : null}
        <ReadinessSurveyForm
          key={formKey}
          phase={phase}
          draft={draft}
          onChange={setDraft}
        />
        <View style={styles.actions}>
          <Button
            mode="contained"
            loading={busy}
            disabled={busy}
            onPress={() => void continueToSession(false)}
            contentStyle={styles.primaryAction}>
            Сохранить и продолжить
          </Button>
          <Button mode="text" disabled={busy} onPress={() => void continueToSession(true)}>
            Пропустить
          </Button>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 12, padding: 16 },
  actions: { gap: 4, paddingTop: 8 },
  primaryAction: { minHeight: 48 },
});
