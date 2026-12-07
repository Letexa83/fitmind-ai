import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Searchbar, Text } from 'react-native-paper';

import { ExerciseIcon } from '@/components/exercise-icon';
import {
  EXERCISE_ICON_GROUP_LABEL,
  EXERCISE_ICON_REGISTRY,
  searchExerciseIcons,
  suggestedExerciseIconKey,
  type ExerciseIconDefinition,
  type ExerciseIconGroup,
} from '@/domain/icons/exercise-icon-registry';
import type { ExerciseCategory, LoadKind } from '@/domain/exercises/constants';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type ExerciseIconPickerProps = {
  selectedKey: string;
  category: ExerciseCategory;
  loadKind: LoadKind;
  previewName: string;
  onSelect: (key: string) => void;
  onResetDefault: () => void;
  onCancel: () => void;
};

const GROUP_ORDER: ExerciseIconGroup[] = [
  'equipment',
  'movement',
  'muscles',
  'cardio',
  'misc',
];

export function ExerciseIconPicker({
  selectedKey,
  category,
  loadKind,
  previewName,
  onSelect,
  onResetDefault,
  onCancel,
}: ExerciseIconPickerProps) {
  const { palette } = useResolvedTheme();
  const [query, setQuery] = useState('');
  const [pendingKey, setPendingKey] = useState(selectedKey);

  const filtered = useMemo(() => searchExerciseIcons(query), [query]);
  const grouped = useMemo(() => groupIcons(filtered), [filtered]);
  const defaultKey = suggestedExerciseIconKey(category, loadKind);

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View style={[styles.preview, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <ExerciseIcon iconKey={pendingKey} size={36} color={palette.primary} />
        <View style={styles.previewText}>
          <Text variant="titleMedium" style={{ color: palette.text }}>
            {previewName.trim() || 'Новое упражнение'}
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            Предпросмотр карточки
          </Text>
        </View>
      </View>

      <Searchbar
        placeholder="Поиск иконки"
        value={query}
        onChangeText={setQuery}
        style={{ backgroundColor: palette.card, marginHorizontal: 16 }}
        inputStyle={{ color: palette.text }}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {GROUP_ORDER.map((group) => {
          const items = grouped.get(group) ?? [];
          if (items.length === 0) {
            return null;
          }
          return (
            <View key={group} style={styles.group}>
              <Text variant="titleSmall" style={{ color: palette.textMuted }}>
                {EXERCISE_ICON_GROUP_LABEL[group]}
              </Text>
              <View style={styles.grid}>
                {items.map((item) => {
                  const selected = item.key === pendingKey;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setPendingKey(item.key)}
                      style={[
                        styles.cell,
                        {
                          backgroundColor: palette.card,
                          borderColor: selected ? palette.primary : palette.border,
                        },
                      ]}>
                      <ExerciseIcon
                        iconKey={item.key}
                        size={28}
                        color={selected ? palette.primary : palette.text}
                      />
                      <Text
                        variant="labelSmall"
                        numberOfLines={2}
                        style={{ color: selected ? palette.primary : palette.text, textAlign: 'center' }}>
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}
        {filtered.length === 0 ? (
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            Ничего не найдено.
          </Text>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <Button mode="text" onPress={onResetDefault}>
          По умолчанию ({EXERCISE_ICON_REGISTRY.find((item) => item.key === defaultKey)?.label})
        </Button>
        <View style={styles.footerRow}>
          <Button mode="outlined" onPress={onCancel} style={styles.flex}>
            Отмена
          </Button>
          <Button mode="contained" onPress={() => onSelect(pendingKey)} style={styles.flex}>
            Выбрать
          </Button>
        </View>
      </View>
    </View>
  );
}

function groupIcons(
  icons: readonly ExerciseIconDefinition[],
): Map<ExerciseIconGroup, ExerciseIconDefinition[]> {
  const map = new Map<ExerciseIconGroup, ExerciseIconDefinition[]>();
  for (const item of icons) {
    const list = map.get(item.group) ?? [];
    list.push(item);
    map.set(item.group, list);
  }
  return map;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  preview: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    margin: 16,
    padding: 12,
  },
  previewText: {
    flex: 1,
    gap: 2,
  },
  content: {
    gap: 16,
    padding: 16,
    paddingBottom: 24,
  },
  group: {
    gap: 8,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  cell: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 10,
    width: '23%',
    minWidth: 72,
    flexGrow: 1,
    maxWidth: '24.5%',
  },
  footer: {
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
    paddingTop: 4,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 8,
  },
  flex: {
    flex: 1,
  },
});
