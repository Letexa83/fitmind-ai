import { ScrollView, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { Stack } from 'expo-router';

import { ExerciseCatalogPanel } from '@/components/exercise-catalog-panel';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

export default function DirectoryExercisesScreen() {
  const { palette } = useResolvedTheme();

  return (
    <ScrollView
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'База упражнений' }} />
      <Text variant="bodySmall" style={{ color: palette.textMuted }}>
        Справочник упражнений. Из редактора программы упражнения по-прежнему можно создавать
        напрямую.
      </Text>
      <ExerciseCatalogPanel />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 12,
    padding: 16,
    paddingBottom: 32,
  },
});
