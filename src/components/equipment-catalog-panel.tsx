import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Searchbar, Text } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { listEquipment } from '@/database/repositories/equipment-repository';
import type { Equipment } from '@/domain/equipment/schemas';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';

export function EquipmentCatalogPanel() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [query, setQuery] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [items, setItems] = useState<Equipment[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const rows = await listEquipment(db, {
      includeArchived,
      nameQuery: query,
    });
    setItems(rows);
    setMessage(null);
  }, [db, includeArchived, query]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void load().catch((error: unknown) => {
        if (!cancelled) {
          setMessage(errorMessage(error));
        }
      });
      return () => {
        cancelled = true;
      };
    }, [load]),
  );

  return (
    <View style={styles.block}>
      <Searchbar
        placeholder="Поиск тренажёра"
        value={query}
        onChangeText={setQuery}
        style={{ backgroundColor: palette.card }}
        inputStyle={{ color: palette.text }}
      />
      <Button
        compact
        mode={includeArchived ? 'contained' : 'outlined'}
        onPress={() => setIncludeArchived((value) => !value)}>
        {includeArchived ? 'Скрыть архив' : 'Показать архив'}
      </Button>
      <Button mode="contained" onPress={() => router.push(appHref('/equipment/new'))}>
        Новый тренажёр
      </Button>
      {items.length === 0 ? (
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Тренажёры не найдены.
        </Text>
      ) : null}
      {items.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          onPress={() => router.push(appHref(`/equipment/${item.id}`))}
          style={[styles.row, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Text variant="titleSmall" style={{ color: palette.text }}>
            {item.name}
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            {[item.manufacturer, item.model, item.gymName].filter(Boolean).join(' · ') ||
              'Без описания'}
            {item.isArchived ? ' · архив' : ''}
          </Text>
        </Pressable>
      ))}
      {message ? (
        <Text variant="bodyMedium" style={{ color: palette.error }}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 12,
  },
  row: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
    padding: 12,
  },
});
