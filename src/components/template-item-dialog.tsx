import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Portal, SegmentedButtons, Text } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';

import { ExerciseIcon } from '@/components/exercise-icon';
import { FormField } from '@/components/form-field';
import { OptionChips } from '@/components/option-chips';
import { listEquipmentForExercise } from '@/database/repositories/equipment-repository';
import { getExercise, listExercises } from '@/database/repositories/exercises-repository';
import type { Equipment } from '@/domain/equipment/schemas';
import type { Exercise } from '@/domain/exercises/schemas';
import {
  SWIM_STROKE_LABEL,
  TREADMILL_MODE_LABEL,
  type SwimStroke,
  type TreadmillMode,
} from '@/domain/programs/constants';
import type { WorkoutTemplateItem } from '@/domain/programs/schemas';
import { addExerciseToDraftDay, updateDraftDayItem } from '@/features/programs/draft-days';
import {
  buildPlanParams,
  emptyPlanParamForm,
  planParamFormFromParams,
  type PlanParamForm,
} from '@/features/programs/plan-param-form';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { errorMessage } from '@/utils/error-message';

const STROKE_OPTIONS = Object.entries(SWIM_STROKE_LABEL).map(([id, label]) => ({ id, label }));
const TREADMILL_MODE_OPTIONS = Object.entries(TREADMILL_MODE_LABEL).map(([id, label]) => ({
  id,
  label,
}));

type TemplateItemDialogProps = {
  templateId: string | null;
  editing: WorkoutTemplateItem | null;
  onDismiss: () => void;
  onSaved: () => void;
};

export function TemplateItemDialog({
  templateId,
  editing,
  onDismiss,
  onSaved,
}: TemplateItemDialogProps) {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const visible = templateId !== null;
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [query, setQuery] = useState('');
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [equipmentId, setEquipmentId] = useState<string | null>(null);
  const [form, setForm] = useState<PlanParamForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) {
      return;
    }
    let cancelled = false;

    async function open() {
      if (editing) {
        const current = await getExercise(db, editing.exerciseId);
        if (!current) {
          throw new Error('Упражнение для этого элемента не найдено.');
        }
        const linked = await listEquipmentForExercise(db, current.id);
        if (cancelled) {
          return;
        }
        setError(null);
        setQuery('');
        setBusy(false);
        setExercise(current);
        setExercises([]);
        setEquipment(linked.filter((item) => !item.isArchived));
        setEquipmentId(editing.equipmentId);
        setForm(planParamFormFromParams(editing.params));
      } else {
        const rows = await listExercises(db);
        if (cancelled) {
          return;
        }
        setError(null);
        setQuery('');
        setBusy(false);
        setExercise(null);
        setExercises(rows);
        setEquipment([]);
        setEquipmentId(null);
        setForm(null);
      }
    }

    void open().catch((loadError) => {
      if (!cancelled) {
        setBusy(false);
        setError(errorMessage(loadError));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [db, editing, visible]);

  async function pickExercise(next: Exercise) {
    setError(null);
    setExercise(next);
    setForm(emptyPlanParamForm(next));
    setEquipmentId(null);
    const linked = await listEquipmentForExercise(db, next.id);
    setEquipment(linked.filter((item) => !item.isArchived));
  }

  async function save() {
    if (!templateId || !exercise || !form) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const params = buildPlanParams(exercise, form);
      if (editing) {
        await updateDraftDayItem(db, editing, { equipmentId, params });
      } else {
        await addExerciseToDraftDay(db, templateId, {
          exerciseId: exercise.id,
          equipmentId,
          params,
        });
      }
      onSaved();
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setBusy(false);
    }
  }

  const filtered = exercises.filter((item) =>
    item.name.toLocaleLowerCase('ru-RU').includes(query.trim().toLocaleLowerCase('ru-RU')),
  );
  const equipmentOptions = [
    { id: 'none', label: 'Без тренажёра' },
    ...equipment.map((item) => ({ id: item.id, label: item.name })),
  ];

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        <Dialog.Title>{editing ? 'Параметры упражнения' : 'Упражнение в день'}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {!exercise && !editing ? (
              <>
                <FormField label="Поиск" value={query} onChangeText={setQuery} autoCapitalize="sentences" />
                {filtered.map((item) => (
                  <Button
                    key={item.id}
                    mode="outlined"
                    icon={() => (
                      <ExerciseIcon iconKey={item.iconKey} size={18} color={palette.primary} />
                    )}
                    onPress={() => void pickExercise(item)}>
                    {item.name}
                  </Button>
                ))}
                {filtered.length === 0 ? (
                  <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                    Нет упражнений по этому запросу.
                  </Text>
                ) : null}
              </>
            ) : null}
            {exercise && form ? (
              <>
                <Text variant="titleMedium" style={{ color: palette.text }}>
                  {exercise.name}
                </Text>
                {!editing ? (
                  <Button mode="text" onPress={() => setExercise(null)}>
                    Выбрать другое
                  </Button>
                ) : null}
                {equipment.length > 0 ? (
                  <OptionChips
                    title="Тренажёр"
                    options={equipmentOptions}
                    selectedIds={[equipmentId ?? 'none']}
                    onToggle={(id) => setEquipmentId(id === 'none' ? null : id)}
                  />
                ) : (
                  <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                    К упражнению пока не привязан тренажёр. Его можно добавить в карточке упражнения.
                  </Text>
                )}
                <ParamFields exercise={exercise} form={form} onChange={setForm} />
              </>
            ) : null}
            {error ? (
              <Text variant="bodyMedium" style={{ color: palette.error }}>
                {error}
              </Text>
            ) : null}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Закрыть</Button>
          {exercise && form ? (
            <Button loading={busy} disabled={busy} onPress={() => void save()}>
              Сохранить
            </Button>
          ) : null}
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

function ParamFields({
  exercise,
  form,
  onChange,
}: {
  exercise: Exercise;
  form: PlanParamForm;
  onChange: (form: PlanParamForm) => void;
}) {
  if (exercise.loadKind === 'swimming') {
    return (
      <View style={styles.params}>
        <FormField
          label="Дистанция, м"
          value={form.distanceMeters}
          onChangeText={(distanceMeters) => onChange({ ...form, distanceMeters })}
          keyboardType="numeric"
        />
        <FormField
          label="Длина бассейна, м"
          value={form.poolLengthMeters}
          onChangeText={(poolLengthMeters) => onChange({ ...form, poolLengthMeters })}
          keyboardType="numeric"
        />
        <OptionChips
          title="Стиль"
          options={STROKE_OPTIONS}
          selectedIds={[form.stroke]}
          onToggle={(id) => onChange({ ...form, stroke: id as SwimStroke })}
        />
      </View>
    );
  }

  if (exercise.loadKind === 'bike') {
    return (
      <View style={styles.params}>
        <FormField
          label="Минуты"
          value={form.durationMinutes}
          onChangeText={(durationMinutes) => onChange({ ...form, durationMinutes })}
          keyboardType="numeric"
        />
        <FormField
          label="Уровень нагрузки"
          value={form.resistanceLevel}
          onChangeText={(resistanceLevel) => onChange({ ...form, resistanceLevel })}
          keyboardType="numeric"
        />
        <FormField
          label="Дистанция, м"
          value={form.bikeDistanceMeters}
          onChangeText={(bikeDistanceMeters) => onChange({ ...form, bikeDistanceMeters })}
          keyboardType="numeric"
        />
      </View>
    );
  }

  if (exercise.loadKind === 'treadmill') {
    return (
      <View style={styles.params}>
        <OptionChips
          title="Режим"
          options={TREADMILL_MODE_OPTIONS}
          selectedIds={[form.treadmillMode]}
          onToggle={(id) => onChange({ ...form, treadmillMode: id as TreadmillMode })}
        />
        <FormField
          label="Минуты"
          value={form.durationMinutes}
          onChangeText={(durationMinutes) => onChange({ ...form, durationMinutes })}
          keyboardType="numeric"
          helperText="Можно оставить пустым, если задана дистанция."
        />
        <FormField
          label="Дистанция, км"
          value={form.treadmillDistanceKm}
          onChangeText={(treadmillDistanceKm) => onChange({ ...form, treadmillDistanceKm })}
          keyboardType="decimal"
          helperText="Можно оставить пустым, если задано время."
        />
        <FormField
          label="Наклон, %"
          value={form.treadmillIncline}
          onChangeText={(treadmillIncline) => onChange({ ...form, treadmillIncline })}
          keyboardType="decimal"
          helperText="Необязательно. 0 — допустимое значение."
        />
        <FormField
          label="Целевая скорость, км/ч"
          value={form.treadmillTargetSpeed}
          onChangeText={(treadmillTargetSpeed) => onChange({ ...form, treadmillTargetSpeed })}
          keyboardType="decimal"
          helperText="Необязательно."
        />
      </View>
    );
  }

  return (
    <View style={styles.params}>
      <FormField
        label="Подходы"
        value={form.sets}
        onChangeText={(sets) => onChange({ ...form, sets })}
        keyboardType="numeric"
      />
      <FormField
        label="Повторения от"
        value={form.minReps}
        onChangeText={(minReps) => onChange({ ...form, minReps })}
        keyboardType="numeric"
      />
      <FormField
        label="Повторения до"
        value={form.maxReps}
        onChangeText={(maxReps) => onChange({ ...form, maxReps })}
        keyboardType="numeric"
      />
      <FormField
        label="Вес, кг"
        value={form.weightKg}
        onChangeText={(weightKg) => onChange({ ...form, weightKg })}
        keyboardType="decimal"
        helperText="Можно оставить пустым."
      />
      <Text variant="labelLarge">Отдых (как в программе, если пусто)</Text>
      <FormField
        label="После рабочего, сек"
        value={form.restSeconds}
        onChangeText={(restSeconds) =>
          onChange({ ...form, restSeconds: restSeconds.replace(/\D/g, '') })
        }
        keyboardType="numeric"
        helperText={
          exercise.recommendedRestSeconds !== null
            ? `Справочник: ${exercise.recommendedRestSeconds} с`
            : 'Пусто = настройки программы'
        }
      />
      <FormField
        label="После разминки, сек"
        value={form.warmupRestSeconds}
        onChangeText={(warmupRestSeconds) =>
          onChange({ ...form, warmupRestSeconds: warmupRestSeconds.replace(/\D/g, '') })
        }
        keyboardType="numeric"
        helperText="Пусто = настройки программы"
      />
      <Text variant="labelLarge">Автозапуск таймера</Text>
      <SegmentedButtons
        value={form.autoStartRest}
        onValueChange={(autoStartRest) =>
          onChange({
            ...form,
            autoStartRest: autoStartRest as PlanParamForm['autoStartRest'],
          })
        }
        buttons={[
          { value: 'inherit', label: 'Как в программе' },
          { value: 'on', label: 'Вкл.' },
          { value: 'off', label: 'Выкл.' },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scrollArea: {
    maxHeight: 460,
    paddingHorizontal: 0,
  },
  body: {
    gap: 10,
    paddingHorizontal: 24,
    paddingBottom: 8,
  },
  params: {
    gap: 8,
  },
});
