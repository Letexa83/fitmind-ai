import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type ActivityMetricProps = {
  label: string;
  value: string;
  unit?: string;
};

export function ActivityMetric({ label, value, unit }: ActivityMetricProps) {
  const { palette, isDark } = useResolvedTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isDark ? '#243044' : '#F3F4F6',
          borderColor: palette.border,
        },
      ]}>
      <Text variant="labelSmall" style={{ color: palette.textMuted }} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="headlineSmall" style={{ color: palette.text }} numberOfLines={1}>
        {value}
      </Text>
      {unit ? (
        <Text variant="labelSmall" style={{ color: palette.textMuted }} numberOfLines={1}>
          {unit}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 10,
    borderWidth: 1,
    flexBasis: '47%',
    flexGrow: 1,
    gap: 2,
    minWidth: 140,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
});
