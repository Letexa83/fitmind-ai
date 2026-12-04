import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { palette } from '@/theme/palette';

export default function SettingsScreen() {
  return (
    <View style={styles.screen}>
      <Text variant="bodyLarge" style={styles.body}>
        Временный экран. Здесь позже появятся тема, единицы измерения и параметры ИИ-тренера.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: palette.background,
    flex: 1,
    padding: 20,
  },
  body: {
    color: palette.textMuted,
  },
});
