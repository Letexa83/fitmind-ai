import { ScrollView, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { Stack } from 'expo-router';

import { EquipmentCatalogPanel } from '@/components/equipment-catalog-panel';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

export default function DirectoryEquipmentScreen() {
  const { palette } = useResolvedTheme();

  return (
    <ScrollView
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Тренажёры' }} />
      <Text variant="bodySmall" style={{ color: palette.textMuted }}>
        Оборудование зала. Связь с упражнением настраивается в карточке упражнения.
      </Text>
      <EquipmentCatalogPanel />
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
