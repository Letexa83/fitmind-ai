import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Searchbar, Text } from 'react-native-paper';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { getPrimaryEquipmentPhoto } from '@/database/repositories/equipment-photos-repository';
import { listEquipment } from '@/database/repositories/equipment-repository';
import type { Equipment } from '@/domain/equipment/schemas';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { resolvePhotoUri } from '@/services/media/photo-service';
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';

export function EquipmentCatalogPanel() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [query, setQuery] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [withPhotosOnly, setWithPhotosOnly] = useState(false);
  const [items, setItems] = useState<Equipment[]>([]);
  const [thumbById, setThumbById] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const rows = await listEquipment(db, {
      includeArchived,
      nameQuery: query,
      withPhotosOnly,
    });
    setItems(rows);
    const thumbs: Record<string, string> = {};
    await Promise.all(
      rows.map(async (item) => {
        const primary = await getPrimaryEquipmentPhoto(db, item.id);
        if (primary) {
          thumbs[item.id] = primary.relativePath;
        }
      }),
    );
    setThumbById(thumbs);
    setMessage(null);
  }, [db, includeArchived, query, withPhotosOnly]);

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
      <View style={styles.filters}>
        <Button
          compact
          mode={includeArchived ? 'contained' : 'outlined'}
          onPress={() => setIncludeArchived((value) => !value)}>
          {includeArchived ? 'Скрыть архив' : 'Показать архив'}
        </Button>
        <Button
          compact
          mode={withPhotosOnly ? 'contained' : 'outlined'}
          onPress={() => setWithPhotosOnly((value) => !value)}>
          С фото
        </Button>
      </View>
      <Button mode="contained" onPress={() => router.push(appHref('/equipment/new'))}>
        Новый тренажёр
      </Button>
      {items.length === 0 ? (
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Тренажёры не найдены.
        </Text>
      ) : null}
      {items.map((item) => {
        const thumb = thumbById[item.id];
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={() => router.push(appHref(`/equipment/${item.id}`))}
            style={[styles.row, { backgroundColor: palette.card, borderColor: palette.border }]}>
            {thumb ? (
              <Image
                source={{ uri: resolvePhotoUri(thumb) }}
                style={styles.thumb}
                contentFit="cover"
              />
            ) : (
              <View style={[styles.thumb, styles.placeholder, { backgroundColor: palette.background }]}>
                <Text variant="labelSmall" style={{ color: palette.textMuted }}>
                  нет
                </Text>
              </View>
            )}
            <View style={styles.meta}>
              <Text variant="titleSmall" style={{ color: palette.text }}>
                {item.name}
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                {[item.manufacturer, item.model, item.gymName].filter(Boolean).join(' · ') ||
                  'Без описания'}
                {item.isArchived ? ' · архив' : ''}
              </Text>
            </View>
          </Pressable>
        );
      })}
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
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  row: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    padding: 10,
  },
  thumb: {
    borderRadius: 8,
    height: 48,
    width: 48,
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
    gap: 2,
  },
});
