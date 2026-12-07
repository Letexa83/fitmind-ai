import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  View,
  type ListRenderItem,
} from 'react-native';
import { Button, Searchbar, Text } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { EntityPhotoThumb } from '@/components/entity-photo-thumb';
import {
  mapEquipmentPhotoThumbs,
  type EntityPhotoThumbInfo,
} from '@/database/repositories/photo-thumbs-repository';
import { listEquipment } from '@/database/repositories/equipment-repository';
import type { Equipment } from '@/domain/equipment/schemas';
import { deleteUnusedEquipmentBulk } from '@/features/catalog/catalog-entity-delete';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';
import { normalizeSearch } from '@/utils/search-normalize';

export function EquipmentCatalogPanel() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [query, setQuery] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [withPhotosOnly, setWithPhotosOnly] = useState(false);
  const [items, setItems] = useState<Equipment[]>([]);
  const [thumbById, setThumbById] = useState<Record<string, EntityPhotoThumbInfo>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const rows = await listEquipment(db, {
      includeArchived,
      nameQuery: query,
      withPhotosOnly,
    });
    setItems(rows);
    setThumbById(await mapEquipmentPhotoThumbs(db, rows.map((item) => item.id)));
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

  const filtered = useMemo(() => {
    const needle = normalizeSearch(query);
    return needle
      ? items.filter((item) => normalizeSearch(item.name).includes(needle))
      : items;
  }, [items, query]);

  const visible = useMemo(() => {
    if (!selectedOnly || !selecting) {
      return filtered;
    }
    const selected = new Set(selectedIds);
    return filtered.filter((item) => selected.has(item.id));
  }, [filtered, selectedIds, selectedOnly, selecting]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((item) => selectedIds.includes(item.id));

  function toggleSelected(id: string) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function toggleSelectAll() {
    if (allFilteredSelected) {
      setSelectedIds([]);
      setSelectedOnly(false);
      return;
    }
    setSelectedIds(filtered.map((item) => item.id));
  }

  function confirmBulkDelete() {
    if (selectedIds.length === 0 || busy) {
      return;
    }
    Alert.alert(
      'Удалить выбранные?',
      `Будет удалено до ${selectedIds.length} тренажёров, если они не используются в программах и тренировках.`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setBusy(true);
              setMessage(null);
              try {
                const byId = new Map(items.map((item) => [item.id, item]));
                const payload = selectedIds
                  .map((id) => byId.get(id))
                  .filter((item): item is Equipment => Boolean(item))
                  .map((item) => ({ id: item.id, name: item.name }));
                const result = await deleteUnusedEquipmentBulk(db, payload);
                setSelectedIds([]);
                setSelectedOnly(false);
                setSelecting(false);
                await load();
                if (result.blocked.length > 0) {
                  const sample = result.blocked
                    .slice(0, 3)
                    .map((item) => `«${item.name}»: ${item.reasons.join(' ')}`)
                    .join('\n');
                  Alert.alert(
                    'Часть не удалена',
                    `Удалено: ${result.deleted}. Нельзя удалить: ${result.blocked.length}.\n${sample}${
                      result.blocked.length > 3 ? '\n…' : ''
                    }\nИх можно архивировать.`,
                  );
                } else {
                  setMessage(result.deleted > 0 ? `Удалено: ${result.deleted}.` : null);
                }
              } catch (error) {
                setMessage(errorMessage(error));
              } finally {
                setBusy(false);
              }
            })();
          },
        },
      ],
    );
  }

  const renderItem: ListRenderItem<Equipment> = useCallback(
    ({ item }) => {
      const thumb = thumbById[item.id];
      const selected = selectedIds.includes(item.id);
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected }}
          onPress={() => {
            if (selecting) {
              toggleSelected(item.id);
              return;
            }
            router.push(appHref(`/equipment/${item.id}`));
          }}
          style={[
            styles.row,
            {
              backgroundColor: palette.card,
              borderColor: selected && selecting ? palette.primary : palette.border,
            },
          ]}>
          <EntityPhotoThumb
            relativePath={thumb?.relativePath ?? null}
            photoCount={thumb?.photoCount ?? 0}
            size="compact"
            editable={false}
          />
          <View style={styles.meta}>
            <Text variant="titleSmall" style={{ color: palette.text }} numberOfLines={2}>
              {item.name}
            </Text>
            <Text variant="bodySmall" style={{ color: palette.textMuted }} numberOfLines={1}>
              {[item.manufacturer, item.model, item.gymName].filter(Boolean).join(' · ') ||
                'Без описания'}
              {item.isArchived ? ' · архив' : ''}
            </Text>
          </View>
          {selecting ? (
            <View
              style={[
                styles.check,
                {
                  backgroundColor: selected ? palette.primary : 'transparent',
                  borderColor: selected ? palette.primary : palette.border,
                },
              ]}>
              {selected ? (
                <MaterialCommunityIcons name="check" size={16} color={palette.onPrimary} />
              ) : null}
            </View>
          ) : null}
        </Pressable>
      );
    },
    [palette, selectedIds, selecting, thumbById],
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
        <Button
          compact
          mode={selecting ? 'contained-tonal' : 'outlined'}
          onPress={() => {
            if (selecting) {
              setSelectedIds([]);
              setSelectedOnly(false);
            }
            setSelecting((value) => !value);
          }}>
          {selecting ? 'Готово' : 'Выбрать'}
        </Button>
      </View>
      {!selecting ? (
        <Button mode="contained" onPress={() => router.push(appHref('/equipment/new'))}>
          Новый тренажёр
        </Button>
      ) : null}
      <View style={styles.countRow}>
        <Text variant="bodySmall" style={{ color: palette.textMuted, flex: 1 }}>
          {`Найдено: ${visible.length}`}
          {selectedOnly ? ' · только выбранные' : ''}
        </Text>
      </View>
      {message ? (
        <Text variant="bodyMedium" style={{ color: message.startsWith('Удалено') ? palette.success : palette.error }}>
          {message}
        </Text>
      ) : null}
      <FlatList
        style={styles.list}
        data={visible}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        windowSize={9}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            Тренажёры не найдены.
          </Text>
        }
      />
      {selecting ? (
        <View style={[styles.footer, { borderTopColor: palette.border }]}>
          <View style={styles.countRow}>
            <Text variant="bodyMedium" style={{ color: palette.text, flex: 1 }}>
              {`Выбрано: ${selectedIds.length}`}
            </Text>
            {filtered.length > 0 ? (
              <Pressable onPress={toggleSelectAll}>
                <Text variant="labelLarge" style={{ color: palette.primary }}>
                  {allFilteredSelected ? 'Снять все' : 'Выбрать все'}
                </Text>
              </Pressable>
            ) : null}
            {selectedIds.length > 0 ? (
              <Pressable onPress={() => setSelectedOnly((value) => !value)}>
                <Text variant="labelLarge" style={{ color: palette.primary }}>
                  {selectedOnly ? 'Все результаты' : 'Посмотреть'}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <Button
            mode="contained"
            buttonColor={palette.error}
            loading={busy}
            disabled={busy || selectedIds.length === 0}
            onPress={confirmBulkDelete}>
            {`Удалить выбранные (${selectedIds.length})`}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { flex: 1, gap: 8, minHeight: 0 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  countRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  list: { flex: 1, minHeight: 0 },
  listContent: { gap: 6, paddingBottom: 12 },
  row: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    minHeight: 68,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  meta: { flex: 1, gap: 2, minWidth: 0 },
  check: {
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 2,
    height: 24,
    justifyContent: 'center',
    width: 24,
  },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, gap: 8, paddingTop: 10 },
});
