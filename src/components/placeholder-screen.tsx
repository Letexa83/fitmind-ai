import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type PlaceholderScreenProps = {
  title: string;
};

export function PlaceholderScreen({ title }: PlaceholderScreenProps) {
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: palette.background, paddingTop: insets.top + 24 },
      ]}>
      <Text variant="headlineMedium" style={{ color: palette.text }}>
        {title}
      </Text>
      <Text variant="bodyLarge" style={{ color: palette.textMuted }}>
        Временный экран. Содержимое раздела появится на следующем этапе.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: 12,
    paddingHorizontal: 20,
  },
});
