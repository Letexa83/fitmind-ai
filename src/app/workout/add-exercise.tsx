import { useEffect } from 'react';
import { View } from 'react-native';
import { Text } from 'react-native-paper';
import { Stack, router, useLocalSearchParams } from 'expo-router';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useExercisePickerStore } from '@/stores/exercise-picker-store';
import { appHref, oneParam } from '@/utils/route-params';

/**
 * Совместимый вход: перенаправляет на полноэкранный /exercises/pick.
 */
export default function AddExerciseToWorkoutScreen() {
  const { palette } = useResolvedTheme();
  const params = useLocalSearchParams<{
    sessionId?: string | string[];
    replaceItemId?: string | string[];
  }>();
  const sessionId = oneParam(params.sessionId);
  const replaceItemId = oneParam(params.replaceItemId);
  const clearSelected = useExercisePickerStore((state) => state.clearSelected);

  useEffect(() => {
    if (!sessionId) {
      return;
    }
    if (replaceItemId) {
      clearSelected('session_replace');
      router.replace(
        appHref(
          `/exercises/pick?scenario=session_replace&sessionId=${sessionId}&replaceItemId=${replaceItemId}`,
        ),
      );
      return;
    }
    clearSelected('session_add');
    router.replace(
      appHref(`/exercises/pick?scenario=session_add&sessionId=${sessionId}`),
    );
  }, [clearSelected, replaceItemId, sessionId]);

  return (
    <View style={{ flex: 1, backgroundColor: palette.background, padding: 16 }}>
      <Stack.Screen options={{ title: 'Подбор упражнений' }} />
      <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
        Открытие подбора…
      </Text>
    </View>
  );
}
