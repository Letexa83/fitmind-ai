import { StyleSheet, View } from 'react-native';
import { Button } from 'react-native-paper';
import { Stack, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExercisePicker } from '@/components/exercise-picker';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { appHref } from '@/utils/route-params';

export default function DirectoryExercisesScreen() {
  const { palette } = useResolvedTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: palette.background, paddingBottom: Math.max(insets.bottom, 8) },
      ]}>
      <Stack.Screen options={{ title: 'База упражнений' }} />
      <View style={styles.content}>
        <Button mode="contained" compact onPress={() => router.push(appHref('/exercises/new'))}>
          Новое упражнение
        </Button>
        <ExercisePicker
          scenario="directory"
          mode="browse"
          allowBulkDelete
          onOpenExercise={(exercise) => router.push(appHref(`/exercises/${exercise.id}`))}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flex: 1, gap: 8, paddingHorizontal: 12, paddingTop: 8 },
});
