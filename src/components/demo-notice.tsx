import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';

export function DemoNotice() {
  const { palette } = useResolvedTheme();

  return (
    <View
      accessibilityRole="text"
      accessibilityLabel="Демонстрационные данные. Пример интерфейса, не ваши тренировки."
      style={[styles.line, { backgroundColor: '#3B2F14', borderColor: palette.warning }]}>
      <Text variant="labelMedium" style={{ color: palette.warning }} numberOfLines={1}>
        Демо · пример интерфейса, не ваши данные
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
});
