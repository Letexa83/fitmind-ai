import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProgramListPanel } from '@/components/program-list-panel';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

export default function ProgramScreen() {
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();

  return (
    <View
      style={[styles.screen, { backgroundColor: palette.background, paddingTop: insets.top + 8 }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text variant="headlineSmall" style={{ color: palette.text }}>
          План
        </Text>
        <ProgramListPanel />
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
    paddingBottom: 24,
    paddingHorizontal: 16,
  },
});
