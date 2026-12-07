import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Switch, Text } from 'react-native-paper';

import { ExerciseIcon } from '@/components/exercise-icon';
import { ExerciseIconPicker } from '@/components/exercise-icon-picker';
import { FormField } from '@/components/form-field';
import { OptionChips } from '@/components/option-chips';
import {
  DUMBBELL_WEIGHT_MODE_LABEL,
  EXERCISE_CATEGORY_LABEL,
  LOAD_KIND_LABEL,
  type ExerciseCategory,
  type LoadKind,
} from '@/domain/exercises/constants';
import { getExerciseIconDefinition, suggestedExerciseIconKey } from '@/domain/icons/exercise-icon-registry';
import { MUSCLE_GROUP_OPTIONS, type MuscleGroupId } from '@/domain/profile/constants';
import {
  applyCategoryToDraft,
  loadKindForCategory,
  type ExerciseDraft,
} from '@/features/exercises/exercise-draft';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

const CATEGORY_OPTIONS = Object.entries(EXERCISE_CATEGORY_LABEL).map(([id, label]) => ({
  id,
  label,
}));

const LOAD_OPTIONS = Object.entries(LOAD_KIND_LABEL).map(([id, label]) => ({ id, label }));

const DUMBBELL_OPTIONS = Object.entries(DUMBBELL_WEIGHT_MODE_LABEL).map(([id, label]) => ({
  id,
  label,
}));

type ExerciseFormProps = {
  draft: ExerciseDraft;
  onChange: (draft: ExerciseDraft) => void;
};

export function ExerciseForm({ draft, onChange }: ExerciseFormProps) {
  const { palette } = useResolvedTheme();
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const secondaryOptions = MUSCLE_GROUP_OPTIONS.filter((option) => option.id !== draft.primaryMuscle);
  const iconLabel = getExerciseIconDefinition(draft.iconKey).label;

  function selectCategory(id: string) {
    if (draft.category === id) {
      return;
    }
    onChange(applyCategoryToDraft(draft, id as ExerciseCategory));
  }

  return (
    <>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <FormField
          label="Название"
          value={draft.name}
          onChangeText={(name) => onChange({ ...draft, name })}
          autoCapitalize="sentences"
          placeholder="Например, тяга гантели"
        />

        <View style={[styles.iconRow, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <ExerciseIcon iconKey={draft.iconKey} size={32} color={palette.primary} />
          <View style={styles.iconText}>
            <Text variant="titleSmall" style={{ color: palette.text }}>
              Иконка упражнения
            </Text>
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {iconLabel}
            </Text>
          </View>
          <Button mode="outlined" compact onPress={() => setIconPickerOpen(true)}>
            Выбрать
          </Button>
        </View>

        <OptionChips
          title="Категория"
          options={CATEGORY_OPTIONS}
          selectedIds={[draft.category]}
          onToggle={selectCategory}
        />
        {draft.category === 'other_cardio' ? (
          <OptionChips
            title="Тип нагрузки"
            helperText="Для прочего кардио выберите, как записывать план: сила, плавание или велосипед."
            options={LOAD_OPTIONS}
            selectedIds={[draft.loadKind]}
            onToggle={(id) => {
              if (draft.loadKind === id) {
                return;
              }
              const loadKind = id as LoadKind;
              onChange({
                ...draft,
                loadKind,
                iconKey: draft.iconKeyLocked
                  ? draft.iconKey
                  : suggestedExerciseIconKey(draft.category, loadKind),
              });
            }}
          />
        ) : (
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            {`Тип нагрузки: ${LOAD_KIND_LABEL[loadKindForCategory(draft.category, draft.loadKind)]}`}
          </Text>
        )}
        {draft.category === 'dumbbells' ? (
          <OptionChips
            title="Как считать вес гантелей"
            options={DUMBBELL_OPTIONS}
            selectedIds={[draft.dumbbellWeightMode ?? 'per_dumbbell']}
            onToggle={(id) =>
              onChange({
                ...draft,
                dumbbellWeightMode: id as ExerciseDraft['dumbbellWeightMode'],
              })
            }
          />
        ) : null}
        <OptionChips
          title="Основная мышца"
          helperText="Нужна ровно одна основная группа."
          options={MUSCLE_GROUP_OPTIONS}
          selectedIds={draft.primaryMuscle ? [draft.primaryMuscle] : []}
          onToggle={(id) => {
            const primaryMuscle = id as MuscleGroupId;
            onChange({
              ...draft,
              primaryMuscle: draft.primaryMuscle === primaryMuscle ? null : primaryMuscle,
              secondaryMuscles: draft.secondaryMuscles.filter((muscle) => muscle !== primaryMuscle),
            });
          }}
        />
        <OptionChips
          title="Дополнительные мышцы"
          options={secondaryOptions}
          selectedIds={draft.secondaryMuscles}
          onToggle={(id) => {
            const muscle = id as MuscleGroupId;
            const selected = draft.secondaryMuscles.includes(muscle);
            onChange({
              ...draft,
              secondaryMuscles: selected
                ? draft.secondaryMuscles.filter((item) => item !== muscle)
                : [...draft.secondaryMuscles, muscle],
            });
          }}
        />
        <FormField
          label="Техника"
          value={draft.techniqueDescription}
          onChangeText={(techniqueDescription) => onChange({ ...draft, techniqueDescription })}
          autoCapitalize="sentences"
          multiline
        />
        <FormField
          label="Заметки"
          value={draft.techniqueNotes}
          onChangeText={(techniqueNotes) => onChange({ ...draft, techniqueNotes })}
          autoCapitalize="sentences"
          multiline
        />
        <FormField
          label="Отдых, секунды"
          value={draft.recommendedRestSeconds}
          onChangeText={(recommendedRestSeconds) =>
            onChange({ ...draft, recommendedRestSeconds: recommendedRestSeconds.replace(/\D/g, '') })
          }
          keyboardType="numeric"
          helperText="Необязательно. От 0 до 3600."
        />
        <View style={styles.switchRow}>
          <Text variant="bodyLarge" style={{ color: palette.text, flex: 1 }}>
            В избранном
          </Text>
          <Switch
            value={draft.isFavorite}
            onValueChange={(isFavorite) => onChange({ ...draft, isFavorite })}
          />
        </View>
      </ScrollView>

      <Modal visible={iconPickerOpen} animationType="slide" onRequestClose={() => setIconPickerOpen(false)}>
        <ExerciseIconPicker
          selectedKey={draft.iconKey}
          category={draft.category}
          loadKind={draft.loadKind}
          previewName={draft.name}
          onCancel={() => setIconPickerOpen(false)}
          onResetDefault={() => {
            onChange({
              ...draft,
              iconKey: suggestedExerciseIconKey(draft.category, draft.loadKind),
              iconKeyLocked: false,
            });
            setIconPickerOpen(false);
          }}
          onSelect={(key) => {
            onChange({
              ...draft,
              iconKey: key,
              iconKeyLocked: true,
            });
            setIconPickerOpen(false);
          }}
        />
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    gap: 16,
    padding: 16,
    paddingBottom: 32,
  },
  iconRow: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    padding: 12,
  },
  iconText: {
    flex: 1,
    gap: 2,
  },
  switchRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    minHeight: 48,
  },
});
