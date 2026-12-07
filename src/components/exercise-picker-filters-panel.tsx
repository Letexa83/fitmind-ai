import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Switch, Text } from 'react-native-paper';

import { OptionChips } from '@/components/option-chips';
import type { Equipment } from '@/domain/equipment/schemas';
import { LOAD_KIND_LABEL, type LoadKind } from '@/domain/exercises/constants';
import { MUSCLE_GROUP_OPTIONS, type MuscleGroupId } from '@/domain/profile/constants';
import {
  equipmentBandLabel,
  type EquipmentBandFilter,
  type ExerciseFilterState,
  type ExerciseSortMode,
} from '@/features/exercises/exercise-filter';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

const EQUIPMENT_BANDS: EquipmentBandFilter[] = [
  'any',
  'with_machine',
  'without_machine',
  'with_equipment',
  'without_equipment',
  'free_weights',
  'machines',
];

const SORT_OPTIONS: { id: ExerciseSortMode; label: string }[] = [
  { id: 'relevance', label: 'По релевантности' },
  { id: 'name', label: 'По названию' },
  { id: 'favorites_first', label: 'Избранные сверху' },
  { id: 'recent', label: 'Недавно использованные' },
  { id: 'frequent', label: 'Часто используемые' },
];

const CARDIO_KIND_OPTIONS: { id: string; label: string }[] = [
  { id: 'any', label: 'Любое кардио' },
  { id: 'swimming', label: LOAD_KIND_LABEL.swimming },
  { id: 'bike', label: LOAD_KIND_LABEL.bike },
  { id: 'treadmill', label: LOAD_KIND_LABEL.treadmill },
];

type ExercisePickerFiltersPanelProps = {
  filters: ExerciseFilterState;
  equipmentCatalog: Equipment[];
  onChange: (patch: Partial<ExerciseFilterState>) => void;
  onReset: () => void;
  onClose: () => void;
};

export function ExercisePickerFiltersPanel({
  filters,
  equipmentCatalog,
  onChange,
  onReset,
  onClose,
}: ExercisePickerFiltersPanelProps) {
  const { palette } = useResolvedTheme();

  function toggleMuscle(id: MuscleGroupId) {
    const set = new Set(filters.muscleGroupIds);
    if (set.has(id)) {
      set.delete(id);
    } else {
      set.add(id);
    }
    onChange({ muscleGroupIds: [...set] });
  }

  function toggleEquipment(id: string) {
    const set = new Set(filters.equipmentIds);
    if (set.has(id)) {
      set.delete(id);
    } else {
      set.add(id);
    }
    onChange({ equipmentIds: [...set] });
  }

  return (
    <View style={[styles.wrap, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <Text variant="titleMedium" style={{ color: palette.text, flex: 1 }}>
          Фильтры
        </Text>
        <Button compact onPress={onReset}>
          Сбросить
        </Button>
        <Button compact mode="contained" onPress={onClose}>
          Готово
        </Button>
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text variant="titleSmall" style={{ color: palette.text }}>
          Оборудование
        </Text>
        <OptionChips
          options={EQUIPMENT_BANDS.map((id) => ({ id, label: equipmentBandLabel(id) }))}
          selectedIds={[filters.equipmentBand]}
          onToggle={(id) => onChange({ equipmentBand: id as EquipmentBandFilter })}
        />

        <Text variant="titleSmall" style={{ color: palette.text }}>
          Конкретное оборудование
        </Text>
        {equipmentCatalog.length === 0 ? (
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            Справочник оборудования пуст.
          </Text>
        ) : (
          <OptionChips
            options={equipmentCatalog.map((item) => ({ id: item.id, label: item.name }))}
            selectedIds={filters.equipmentIds}
            onToggle={toggleEquipment}
          />
        )}

        <Text variant="titleSmall" style={{ color: palette.text }}>
          Мышечные группы
        </Text>
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          По умолчанию — основные целевые. Несколько групп: логическое ИЛИ.
        </Text>
        <OptionChips
          options={MUSCLE_GROUP_OPTIONS.map((item) => ({ id: item.id, label: item.label }))}
          selectedIds={filters.muscleGroupIds}
          onToggle={(id) => toggleMuscle(id as MuscleGroupId)}
        />
        <View style={styles.switchRow}>
          <Text variant="bodyMedium" style={{ color: palette.text, flex: 1 }}>
            Учитывать вспомогательные мышцы
          </Text>
          <Switch
            value={filters.includeSecondaryMuscles}
            onValueChange={(includeSecondaryMuscles) => onChange({ includeSecondaryMuscles })}
          />
        </View>

        <Text variant="titleSmall" style={{ color: palette.text }}>
          Вид кардио
        </Text>
        <OptionChips
          options={CARDIO_KIND_OPTIONS}
          selectedIds={[filters.cardioLoadKind ?? 'any']}
          onToggle={(id) =>
            onChange({
              cardioLoadKind: id === 'any' ? null : (id as LoadKind),
              loadKind: id === 'any' ? filters.loadKind : 'cardio',
            })
          }
        />

        <Text variant="titleSmall" style={{ color: palette.text }}>
          Дополнительно
        </Text>
        <View style={styles.switchRow}>
          <Text variant="bodyMedium" style={{ color: palette.text, flex: 1 }}>
            Только избранное
          </Text>
          <Switch
            value={filters.favoritesOnly}
            onValueChange={(favoritesOnly) => onChange({ favoritesOnly })}
          />
        </View>
        <View style={styles.switchRow}>
          <Text variant="bodyMedium" style={{ color: palette.text, flex: 1 }}>
            С фотографией
          </Text>
          <Switch
            value={filters.withPhotosOnly}
            onValueChange={(withPhotosOnly) => onChange({ withPhotosOnly })}
          />
        </View>
        <View style={styles.switchRow}>
          <Text variant="bodyMedium" style={{ color: palette.text, flex: 1 }}>
            Показать архив
          </Text>
          <Switch
            value={filters.includeArchived || filters.archivedOnly}
            onValueChange={(value) =>
              onChange({
                includeArchived: value,
                archivedOnly: value ? filters.archivedOnly : false,
              })
            }
          />
        </View>
        <View style={styles.switchRow}>
          <Text variant="bodyMedium" style={{ color: palette.text, flex: 1 }}>
            Только архив
          </Text>
          <Switch
            value={filters.archivedOnly}
            onValueChange={(archivedOnly) =>
              onChange({
                archivedOnly,
                includeArchived: archivedOnly ? true : filters.includeArchived,
              })
            }
          />
        </View>

        <Text variant="titleSmall" style={{ color: palette.text }}>
          Сортировка
        </Text>
        <OptionChips
          options={SORT_OPTIONS}
          selectedIds={[filters.sort]}
          onToggle={(id) => onChange({ sort: id as ExerciseSortMode })}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  body: { gap: 12, padding: 16, paddingBottom: 40 },
  switchRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    minHeight: 48,
  },
});
