import { ScrollView, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { Stack } from 'expo-router';

import { ScheduleReasonsPanel } from '@/components/schedule-reasons-panel';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

export default function DirectoryReasonsScreen() {
  const { palette } = useResolvedTheme();

  return (
    <ScrollView
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Причины отмен и переносов' }} />
      <Text variant="bodySmall" style={{ color: palette.textMuted }}>
        Справочник причин для действий с календарными тренировками.
      </Text>
      <ScheduleReasonsPanel />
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
