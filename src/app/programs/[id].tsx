import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { Stack, useLocalSearchParams } from 'expo-router';

import { ProgramEditor } from '@/components/program-editor';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { oneParam } from '@/utils/route-params';

export default function ProgramDetailScreen() {
  const { palette } = useResolvedTheme();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const programId = oneParam(params.id);

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ title: 'Программа' }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {programId ? (
          <ProgramEditor programId={programId} />
        ) : (
          <Text variant="bodyLarge" style={{ color: palette.textMuted }}>
            Программа не найдена.
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    gap: 12,
    padding: 16,
    paddingBottom: 32,
  },
});
