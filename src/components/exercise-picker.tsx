import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  View,
  type ListRenderItem,
} from 'react-native';
import { Button, Chip, Menu, Searchbar, Text } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';
import { router, useFocusEffect } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { ExercisePickerFiltersPanel } from '@/components/exercise-picker-filters-panel';
import { ExercisePickerRowCard } from '@/components/exercise-picker-row';
import { OptionChips } from '@/components/option-chips';
import type { Exercise } from '@/domain/exercises/schemas';
import { MUSCLE_GROUP_OPTIONS, type MuscleGroupId } from '@/domain/profile/constants';
import {
  countActiveAdvancedFilters,
  filterExercisePickerRows,
  machineQuickFilterLabel,
  type EquipmentBandFilter,
  type ExerciseFilterState,
  type ExercisePickerRow,
  type LoadKindFilter,
} from '@/features/exercises/exercise-filter';
import { deleteUnusedExercisesBulk } from '@/features/catalog/catalog-entity-delete';
import { loadExercisePickerDataset } from '@/features/exercises/load-exercise-picker-data';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useCatalogCreateBridgeStore } from '@/stores/catalog-create-bridge-store';
import {
  useExercisePickerFilters,
  useExercisePickerSelectedIds,
  useExercisePickerStore,
  type ExercisePickerScenario,
} from '@/stores/exercise-picker-store';
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';

const LOAD_CHIPS: { id: LoadKindFilter; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'strength', label: 'Силовые' },
  { id: 'cardio', label: 'Кардио' },
];

const MACHINE_QUICK: { id: EquipmentBandFilter; label: string }[] = [
  { id: 'any', label: 'Все тренажёры' },
  { id: 'with_machine', label: 'С тренажёром' },
  { id: 'without_machine', label: 'Без тренажёра' },
];

type ExercisePickerProps = {
  scenario: ExercisePickerScenario;
  mode: 'browse' | 'single' | 'multi';
  /** В режиме browse: кнопка «Выбрать» и пакетное удаление незанятых. */
  allowBulkDelete?: boolean;
  subtitle?: string | null;
  onSelect?: (exercise: Exercise) => void;
  onConfirmMulti?: (exercises: Exercise[]) => void | Promise<void>;
  onOpenExercise?: (exercise: Exercise) => void;
  onCreateExercise?: (prefillName?: string) => void;
  confirmLabel?: string;
  emptyHint?: string;
  /** Показывать действия создания в пустом состоянии и (снаружи) через +. */
  allowCreate?: boolean;
};

export function ExercisePicker({
  scenario,
  mode,
  allowBulkDelete = false,
  subtitle,
  onSelect,
  onConfirmMulti,
  onOpenExercise,
  onCreateExercise,
  confirmLabel = 'Добавить упражнения',
  emptyHint = 'Ничего не найдено.',
  allowCreate = true,
}: ExercisePickerProps) {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const ensure = useExercisePickerStore((state) => state.ensure);
  const filters = useExercisePickerFilters(scenario);
  const setFilters = useExercisePickerStore((state) => state.setFilters);
  const resetFilters = useExercisePickerStore((state) => state.resetFilters);
  const selectedIds = useExercisePickerSelectedIds(scenario);
  const setSelectedIds = useExercisePickerStore((state) => state.setSelectedIds);
  const toggleSelectedId = useExercisePickerStore((state) => state.toggleSelectedId);
  const clearSelected = useExercisePickerStore((state) => state.clearSelected);
  const takeCreatedExercise = useCatalogCreateBridgeStore((state) => state.takeCreatedExercise);

  useEffect(() => {
    ensure(scenario);
  }, [ensure, scenario]);

  const [queryText, setQueryText] = useState(filters.query);
  const [rows, setRows] = useState<ExercisePickerRow[]>([]);
  const [equipmentCatalog, setEquipmentCatalog] = useState<
    Awaited<ReturnType<typeof loadExercisePickerDataset>>['equipmentCatalog']
  >([]);
  const [thumbById, setThumbById] = useState<
    Awaited<ReturnType<typeof loadExercisePickerDataset>>['thumbById']
  >({});
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [message, setMessage] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [musclesOpen, setMusclesOpen] = useState(false);
  const [machineMenuOpen, setMachineMenuOpen] = useState(false);
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [selectingForDelete, setSelectingForDelete] = useState(false);

  const effectiveMode: 'browse' | 'single' | 'multi' =
    allowBulkDelete && selectingForDelete && mode === 'browse' ? 'multi' : mode;

  const reload = useCallback(async () => {
    setLoadState('loading');
    const dataset = await loadExercisePickerDataset(db);
    setRows(dataset.rows);
    setEquipmentCatalog(dataset.equipmentCatalog);
    setThumbById(dataset.thumbById);
    setMessage(null);
    setLoadState('ready');
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        try {
          await reload();
          if (cancelled) {
            return;
          }
          const created = takeCreatedExercise();
          if (!created) {
            return;
          }
          if (created.autoSelectScenario && created.autoSelectScenario !== scenario) {
            // Вернуть в мост — подбор другого сценария заберёт сам.
            useCatalogCreateBridgeStore.getState().markExerciseCreated(created.id, {
              autoSelectScenario: created.autoSelectScenario,
            });
            return;
          }
          if (mode === 'multi') {
            const current =
              useExercisePickerStore.getState().byScenario[scenario]?.selectedIds ?? [];
            if (!current.includes(created.id)) {
              setSelectedIds(scenario, [...current, created.id]);
            }
            setSelectedOnly(true);
          } else if (mode === 'single' && created.autoSelectScenario === scenario) {
            const match = (
              await loadExercisePickerDataset(db)
            ).rows.find((row) => row.exercise.id === created.id);
            if (match) {
              onSelect?.(match.exercise);
            }
          }
        } catch (error: unknown) {
          if (!cancelled) {
            setLoadState('error');
            setMessage(errorMessage(error));
          }
        }
      })();
      return () => {
        cancelled = true;
      };
      // onSelect стабилен по сценарию экрана
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reload, scenario, takeCreatedExercise, setSelectedIds, mode, db]),
  );

  function openCreateExercise(prefillName?: string) {
    if (onCreateExercise) {
      onCreateExercise(prefillName);
      return;
    }
    const name = prefillName?.trim() ? encodeURIComponent(prefillName.trim()) : '';
    const auto = mode === 'multi' || mode === 'single' ? '&autoSelect=1' : '';
    router.push(
      appHref(
        `/exercises/new?returnTo=back&scenario=${scenario}${auto}${
          name ? `&namePrefill=${name}` : ''
        }`,
      ),
    );
  }

  const hasActiveFilters =
    Boolean(filters.query) ||
    filters.loadKind !== 'all' ||
    filters.equipmentBand !== 'any' ||
    filters.muscleGroupIds.length > 0 ||
    filters.equipmentIds.length > 0 ||
    filters.favoritesOnly ||
    filters.withPhotosOnly ||
    filters.archivedOnly ||
    filters.includeArchived ||
    Boolean(filters.cardioLoadKind);

  useEffect(() => {
    const handle = setTimeout(() => {
      if (queryText !== filters.query) {
        setFilters(scenario, { query: queryText });
      }
    }, 200);
    return () => clearTimeout(handle);
  }, [queryText, filters.query, scenario, setFilters]);

  const filtered = useMemo(
    () => filterExercisePickerRows(rows, filters),
    [rows, filters],
  );

  const visible = useMemo(() => {
    if (!selectedOnly || effectiveMode !== 'multi') {
      return filtered;
    }
    const selected = new Set(selectedIds);
    return filtered.filter((row) => selected.has(row.exercise.id));
  }, [filtered, selectedOnly, selectedIds, effectiveMode]);

  const advancedCount = countActiveAdvancedFilters({
    ...filters,
    // мышцы и быстрый machine-фильтр показываем на главном экране — в бейдже «ещё»
    equipmentBand:
      filters.equipmentBand === 'with_machine' ||
      filters.equipmentBand === 'without_machine' ||
      filters.equipmentBand === 'any'
        ? 'any'
        : filters.equipmentBand,
    muscleGroupIds: [],
  });

  function patchFilters(patch: Partial<ExerciseFilterState>) {
    setFilters(scenario, patch);
  }

  function handleRowPress(row: ExercisePickerRow) {
    if (effectiveMode === 'browse') {
      onOpenExercise?.(row.exercise);
      return;
    }
    if (effectiveMode === 'multi') {
      toggleSelectedId(scenario, row.exercise.id);
      return;
    }
    onSelect?.(row.exercise);
  }

  function confirmBulkDelete() {
    if (selectedIds.length === 0 || confirmBusy) {
      return;
    }
    Alert.alert(
      'Удалить выбранные?',
      `Будет удалено до ${selectedIds.length} упражнений, если они не используются в программах и тренировках.`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setConfirmBusy(true);
              setMessage(null);
              try {
                const byId = new Map(rows.map((row) => [row.exercise.id, row.exercise]));
                const items = selectedIds
                  .map((id) => byId.get(id))
                  .filter((item): item is Exercise => Boolean(item))
                  .map((item) => ({ id: item.id, name: item.name }));
                const result = await deleteUnusedExercisesBulk(db, items);
                clearSelected(scenario);
                setSelectedOnly(false);
                setSelectingForDelete(false);
                await reload();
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
                setConfirmBusy(false);
              }
            })();
          },
        },
      ],
    );
  }

  async function confirmMulti() {
    if (!onConfirmMulti || confirmBusy || selectedIds.length === 0) {
      return;
    }
    setConfirmBusy(true);
    try {
      const byId = new Map(rows.map((row) => [row.exercise.id, row.exercise]));
      const selected = selectedIds
        .map((id) => byId.get(id))
        .filter((item): item is Exercise => Boolean(item));
      await onConfirmMulti(selected);
      clearSelected(scenario);
      setSelectedOnly(false);
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setConfirmBusy(false);
    }
  }

  const renderItem: ListRenderItem<ExercisePickerRow> = useCallback(
    ({ item }) => (
      <ExercisePickerRowCard
        row={item}
        thumb={thumbById[item.exercise.id]}
        mode={effectiveMode}
        selected={selectedIds.includes(item.exercise.id)}
        onPress={() => handleRowPress(item)}
      />
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effectiveMode, selectedIds, thumbById],
  );

  const muscleCount = filters.muscleGroupIds.length;
  const machineBandIsQuick =
    filters.equipmentBand === 'any' ||
    filters.equipmentBand === 'with_machine' ||
    filters.equipmentBand === 'without_machine';

  return (
    <View style={styles.root}>
      {subtitle ? (
        <Text variant="bodySmall" style={{ color: palette.textMuted }} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}

      <Searchbar
        placeholder="Найти упражнение…"
        value={queryText}
        onChangeText={setQueryText}
        style={[styles.search, { backgroundColor: palette.card }]}
        inputStyle={{ color: palette.text, minHeight: 0 }}
      />

      <View style={styles.loadRow}>
        {LOAD_CHIPS.map((item) => {
          const selected = filters.loadKind === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => patchFilters({ loadKind: item.id })}
              style={[
                styles.loadChip,
                {
                  backgroundColor: selected ? palette.card : 'transparent',
                  borderColor: selected ? palette.primary : palette.border,
                },
              ]}>
              <Text
                variant="labelLarge"
                style={{ color: selected ? palette.primary : palette.textMuted }}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.quickRow}>
        <View style={styles.machineWrap}>
          <Menu
            visible={machineMenuOpen}
            onDismiss={() => setMachineMenuOpen(false)}
            anchor={
              <Pressable
                accessibilityRole="button"
                onPress={() => setMachineMenuOpen(true)}
                style={[
                  styles.machineBtn,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}>
                <Text
                  variant="bodyMedium"
                  style={{ color: palette.text, flexShrink: 1, minWidth: 72 }}
                  numberOfLines={1}>
                  {machineBandIsQuick
                    ? machineQuickFilterLabel(filters.equipmentBand)
                    : equipmentBandFallback(filters.equipmentBand)}
                </Text>
                <MaterialCommunityIcons name="chevron-down" size={20} color={palette.textMuted} />
              </Pressable>
            }>
            {MACHINE_QUICK.map((item) => (
              <Menu.Item
                key={item.id}
                title={item.label}
                onPress={() => {
                  patchFilters({ equipmentBand: item.id });
                  setMachineMenuOpen(false);
                }}
              />
            ))}
          </Menu>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => setMusclesOpen(true)}
          style={[
            styles.muscleBtn,
            {
              backgroundColor: palette.card,
              borderColor: muscleCount > 0 ? palette.primary : palette.border,
            },
          ]}>
          <MaterialCommunityIcons
            name="filter-variant"
            size={18}
            color={muscleCount > 0 ? palette.primary : palette.textMuted}
          />
          <Text
            variant="labelLarge"
            style={{ color: muscleCount > 0 ? palette.primary : palette.text }}>
            {muscleCount > 0 ? `Мышцы · ${muscleCount}` : 'Мышцы'}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => setAdvancedOpen(true)}
          style={[
            styles.moreBtn,
            {
              backgroundColor: palette.card,
              borderColor: advancedCount > 0 ? palette.primary : palette.border,
            },
          ]}>
          <MaterialCommunityIcons
            name="tune-variant"
            size={18}
            color={advancedCount > 0 ? palette.primary : palette.textMuted}
          />
        </Pressable>
      </View>

      {(filters.muscleGroupIds.length > 0 ||
        (!machineBandIsQuick && filters.equipmentBand !== 'any') ||
        filters.favoritesOnly ||
        filters.withPhotosOnly) && (
        <View style={styles.chips}>
          {filters.muscleGroupIds.map((id) => {
            const label =
              MUSCLE_GROUP_OPTIONS.find((item) => item.id === id)?.label ?? id;
            return (
              <Chip
                key={id}
                compact
                onClose={() =>
                  patchFilters({
                    muscleGroupIds: filters.muscleGroupIds.filter((item) => item !== id),
                  })
                }>
                {label}
              </Chip>
            );
          })}
          {filters.favoritesOnly ? (
            <Chip compact onClose={() => patchFilters({ favoritesOnly: false })}>
              Избранное
            </Chip>
          ) : null}
          {filters.withPhotosOnly ? (
            <Chip compact onClose={() => patchFilters({ withPhotosOnly: false })}>
              С фото
            </Chip>
          ) : null}
        </View>
      )}

      <View style={styles.countRow}>
        <Text variant="bodySmall" style={{ color: palette.textMuted, flex: 1 }}>
          {loadState === 'loading'
            ? 'Загрузка…'
            : loadState === 'error'
              ? 'Ошибка загрузки'
              : `Найдено: ${visible.length}${selectedOnly ? ' · только выбранные' : ''}`}
        </Text>
        {allowBulkDelete && mode === 'browse' ? (
          <Pressable
            onPress={() => {
              if (selectingForDelete) {
                clearSelected(scenario);
                setSelectedOnly(false);
              }
              setSelectingForDelete((value) => !value);
            }}>
            <Text variant="labelLarge" style={{ color: palette.primary }}>
              {selectingForDelete ? 'Готово' : 'Выбрать'}
            </Text>
          </Pressable>
        ) : null}
        {hasActiveFilters ? (
          <Pressable
            onPress={() => {
              resetFilters(scenario);
              setQueryText('');
              setSelectedOnly(false);
            }}>
            <Text variant="labelLarge" style={{ color: palette.primary }}>
              Сбросить
            </Text>
          </Pressable>
        ) : null}
      </View>

      {message ? (
        <Text
          variant="bodyMedium"
          style={{ color: loadState === 'error' ? palette.error : palette.error }}>
          {message}
        </Text>
      ) : null}

      <FlatList
        style={styles.list}
        data={loadState === 'ready' ? visible : []}
        keyExtractor={(item) => item.exercise.id}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={14}
        windowSize={9}
        maxToRenderPerBatch={14}
        removeClippedSubviews
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          loadState === 'loading' ? (
            <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
              Загрузка справочника…
            </Text>
          ) : loadState === 'error' ? (
            <View style={styles.emptyBox}>
              <Text variant="bodyMedium" style={{ color: palette.error }}>
                Не удалось загрузить упражнения.
              </Text>
              <Button mode="outlined" onPress={() => void reload()}>
                Повторить
              </Button>
            </View>
          ) : rows.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                Справочник пуст. Загрузите каталог в Настройках или создайте упражнение.
              </Text>
              {allowCreate ? (
                <Button mode="contained" onPress={() => openCreateExercise()}>
                  Создать упражнение
                </Button>
              ) : null}
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                {emptyHint}
              </Text>
              {allowCreate ? (
                <Button
                  mode="contained"
                  onPress={() => openCreateExercise(queryText.trim() || undefined)}>
                  Создать упражнение
                </Button>
              ) : null}
              {hasActiveFilters ? (
                <Button
                  mode="outlined"
                  onPress={() => {
                    resetFilters(scenario);
                    setQueryText('');
                    setSelectedOnly(false);
                  }}>
                  Сбросить фильтры
                </Button>
              ) : null}
            </View>
          )
        }
      />

      {effectiveMode === 'multi' ? (
        <View style={[styles.footer, { borderTopColor: palette.border, backgroundColor: palette.background }]}>
          <View style={styles.footerTop}>
            <Text variant="bodyMedium" style={{ color: palette.text, flex: 1 }}>
              {`Выбрано: ${selectedIds.length}`}
            </Text>
            {filtered.length > 0 ? (
              <Pressable
                onPress={() => {
                  const filteredIds = filtered.map((row) => row.exercise.id);
                  const allSelected =
                    filteredIds.length > 0 &&
                    filteredIds.every((id) => selectedIds.includes(id));
                  if (allSelected) {
                    clearSelected(scenario);
                    setSelectedOnly(false);
                  } else {
                    setSelectedIds(scenario, filteredIds);
                  }
                }}>
                <Text variant="labelLarge" style={{ color: palette.primary }}>
                  {filtered.length > 0 &&
                  filtered.every((row) => selectedIds.includes(row.exercise.id))
                    ? 'Снять все'
                    : 'Выбрать все'}
                </Text>
              </Pressable>
            ) : null}
            {selectedIds.length > 0 ? (
              <Pressable onPress={() => setSelectedOnly((value) => !value)} style={{ marginLeft: 12 }}>
                <Text variant="labelLarge" style={{ color: palette.primary }}>
                  {selectedOnly ? 'Все результаты' : 'Посмотреть'}
                </Text>
              </Pressable>
            ) : null}
            {selectedOnly && selectedIds.length > 0 ? (
              <Pressable
                onPress={() => {
                  clearSelected(scenario);
                  setSelectedOnly(false);
                }}
                style={{ marginLeft: 12 }}>
                <Text variant="labelLarge" style={{ color: palette.error }}>
                  Очистить
                </Text>
              </Pressable>
            ) : null}
          </View>
          {selectingForDelete ? (
            <Button
              mode="contained"
              buttonColor={palette.error}
              loading={confirmBusy}
              disabled={confirmBusy || selectedIds.length === 0}
              onPress={confirmBulkDelete}>
              {`Удалить выбранные (${selectedIds.length})`}
            </Button>
          ) : (
            <Button
              mode="contained"
              loading={confirmBusy}
              disabled={confirmBusy || selectedIds.length === 0}
              onPress={() => void confirmMulti()}>
              {`${confirmLabel} (${selectedIds.length})`}
            </Button>
          )}
        </View>
      ) : null}

      <Modal visible={musclesOpen} animationType="slide" onRequestClose={() => setMusclesOpen(false)}>
        <View style={[styles.modal, { backgroundColor: palette.background }]}>
          <View style={styles.modalHeader}>
            <Text variant="titleMedium" style={{ color: palette.text, flex: 1 }}>
              Мышечные группы
            </Text>
            <Button
              compact
              onPress={() => patchFilters({ muscleGroupIds: [] })}>
              Сбросить
            </Button>
            <Button compact mode="contained" onPress={() => setMusclesOpen(false)}>
              Готово
            </Button>
          </View>
          <OptionChips
            options={MUSCLE_GROUP_OPTIONS.map((item) => ({ id: item.id, label: item.label }))}
            selectedIds={filters.muscleGroupIds}
            onToggle={(id) => {
              const set = new Set(filters.muscleGroupIds);
              const muscleId = id as MuscleGroupId;
              if (set.has(muscleId)) {
                set.delete(muscleId);
              } else {
                set.add(muscleId);
              }
              patchFilters({ muscleGroupIds: [...set] });
            }}
          />
          <View style={styles.switchLike}>
            <Text variant="bodyMedium" style={{ color: palette.text, flex: 1 }}>
              Учитывать вспомогательные
            </Text>
            <Button
              mode={filters.includeSecondaryMuscles ? 'contained-tonal' : 'outlined'}
              compact
              onPress={() =>
                patchFilters({ includeSecondaryMuscles: !filters.includeSecondaryMuscles })
              }>
              {filters.includeSecondaryMuscles ? 'Вкл.' : 'Выкл.'}
            </Button>
          </View>
        </View>
      </Modal>

      <Modal
        visible={advancedOpen}
        animationType="slide"
        onRequestClose={() => setAdvancedOpen(false)}>
        <ExercisePickerFiltersPanel
          filters={filters}
          equipmentCatalog={equipmentCatalog}
          onChange={patchFilters}
          onReset={() => resetFilters(scenario)}
          onClose={() => setAdvancedOpen(false)}
        />
      </Modal>
    </View>
  );
}

function equipmentBandFallback(band: EquipmentBandFilter): string {
  if (band === 'with_equipment') return 'С оборудованием';
  if (band === 'without_equipment') return 'Без оборудования';
  if (band === 'free_weights') return 'Свободные веса';
  if (band === 'machines') return 'Тренажёры';
  return 'Фильтр оборудования';
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: 8 },
  search: { elevation: 0 },
  loadRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  loadChip: {
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  quickRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  machineWrap: { flex: 1, minWidth: 140 },
  machineBtn: {
    alignItems: 'center',
    alignSelf: 'stretch',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: 12,
    width: '100%',
  },
  muscleBtn: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    flexShrink: 0,
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  moreBtn: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexShrink: 0,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  countRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  list: { flex: 1, minHeight: 0 },
  listContent: { gap: 6, paddingBottom: 12 },
  emptyBox: { gap: 12, paddingVertical: 24 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
    paddingTop: 10,
  },
  footerTop: { alignItems: 'center', flexDirection: 'row' },
  modal: { flex: 1, gap: 12, padding: 16, paddingTop: 48 },
  modalHeader: { alignItems: 'center', flexDirection: 'row', gap: 4 },
  switchLike: { alignItems: 'center', flexDirection: 'row', gap: 8, marginTop: 12 },
});
