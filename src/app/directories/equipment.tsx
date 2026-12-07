import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EquipmentCatalogPanel } from '@/components/equipment-catalog-panel';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

export default function DirectoryEquipmentScreen() {
  const { palette } = useResolvedTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: palette.background, paddingBottom: Math.max(insets.bottom, 8) },
      ]}>
      <Stack.Screen options={{ title: 'Тренажёры' }} />
      <View style={styles.content}>
        <EquipmentCatalogPanel />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 12, paddingTop: 8 },
});
