import { StyleSheet, View } from 'react-native';
import { Chip, Text } from 'react-native-paper';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type Option = {
  id: string;
  label: string;
};

type OptionChipsProps = {
  title?: string;
  options: readonly Option[];
  selectedIds: readonly string[];
  onToggle: (id: string) => void;
  helperText?: string;
};

export function OptionChips({
  title,
  options,
  selectedIds,
  onToggle,
  helperText,
}: OptionChipsProps) {
  const { palette } = useResolvedTheme();

  return (
    <View style={styles.block}>
      {title ? (
        <Text variant="titleMedium" style={{ color: palette.text }}>
          {title}
        </Text>
      ) : null}
      {helperText ? (
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          {helperText}
        </Text>
      ) : null}
      <View style={styles.row}>
        {options.map((option) => {
          const selected = selectedIds.includes(option.id);
          return (
            <Chip
              key={option.id}
              selected={selected}
              onPress={() => onToggle(option.id)}
              style={[
                styles.chip,
                {
                  backgroundColor: selected ? palette.primary : palette.card,
                  borderColor: palette.border,
                },
              ]}
              textStyle={{ color: selected ? palette.onPrimary : palette.text }}
              showSelectedOverlay={false}>
              {option.label}
            </Chip>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    minHeight: 40,
  },
});
