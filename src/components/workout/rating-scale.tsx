import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type RatingScaleProps = {
  label: string;
  value: number | null;
  max: 5 | 10;
  lowLabel: string;
  highLabel: string;
  onChange: (value: number | null) => void;
};

/**
 * Единая шкала оценок: 1–5 одна строка; 1–10 две симметричные строки по 5.
 * Повторное нажатие снимает оценку. Без значений по умолчанию.
 */
export function RatingScale({
  label,
  value,
  max,
  lowLabel,
  highLabel,
  onChange,
}: RatingScaleProps) {
  const { palette } = useResolvedTheme();
  const options = Array.from({ length: max }, (_, index) => index + 1);
  const rows =
    max === 10
      ? [options.slice(0, 5), options.slice(5, 10)]
      : [options];

  return (
    <View style={styles.root}>
      <View style={styles.titleRow}>
        <Text variant="titleSmall" style={{ color: palette.text, flex: 1 }}>
          {label}
        </Text>
        <Text variant="labelLarge" style={{ color: palette.textMuted }}>
          {value == null ? '—' : `${value}/${max}`}
        </Text>
      </View>
      <View style={styles.rows}>
        {rows.map((row, rowIndex) => (
          <View key={`row-${rowIndex}`} style={styles.row}>
            {row.map((option) => {
              const selected = value === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${label}: ${option}`}
                  onPress={() => onChange(selected ? null : option)}
                  style={[
                    styles.btn,
                    {
                      backgroundColor: selected ? palette.primary : palette.card,
                      borderColor: selected ? palette.primary : palette.border,
                    },
                  ]}>
                  <Text
                    variant="titleSmall"
                    style={{
                      color: selected ? palette.onPrimary : palette.text,
                      fontWeight: selected ? '700' : '500',
                    }}>
                    {String(option)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <View style={styles.labels}>
        <Text variant="bodySmall" style={{ color: palette.textMuted, flex: 1 }}>
          {lowLabel}
        </Text>
        <Text
          variant="bodySmall"
          style={{ color: palette.textMuted, flex: 1, textAlign: 'right' }}>
          {highLabel}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 6 },
  titleRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  rows: { gap: 6 },
  row: { flexDirection: 'row', gap: 6 },
  btn: {
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: 48,
  },
  labels: { flexDirection: 'row', gap: 8 },
});
