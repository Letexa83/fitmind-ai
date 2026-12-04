import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { palette } from '@/theme/palette';
import { DEMO_DATA_NOTICE } from '@/features/today/demo-today';

export function DemoNotice() {
  return (
    <View accessibilityRole="text" style={styles.banner}>
      <Text variant="labelLarge" style={styles.title}>
        Демонстрационные данные
      </Text>
      <Text variant="bodyMedium" style={styles.body}>
        {DEMO_DATA_NOTICE}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#3B2F14',
    borderColor: palette.warning,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  title: {
    color: palette.warning,
  },
  body: {
    color: palette.text,
  },
});
