import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Button, Text, TextInput } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { OverflowMenu } from '@/components/ui/overflow-menu';
import {
  WEIGHT_ACCOUNTING_MODE_LABEL,
  type WeightAccountingMode,
} from '@/domain/workout/constants';
import { RIR_OPTIONS, RIR_TERM_HINT, type RirSelection } from '@/domain/workout/rir';
import {
  buildDisplaySetLabels,
  summarizeSetCounts,
} from '@/domain/workout/set-index';
import type { StrengthSet } from '@/domain/workout/schemas';
import {
  formatWeightInput,
  nextWeightOnStep,
  parseWeightInput,
} from '@/domain/workout/weight-step';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type StrengthSetsPanelProps = {
  sets: readonly StrengthSet[];
  plannedWorking: number | null;
  weightStepKg: number;
  weightMode: WeightAccountingMode;
  canEdit: boolean;
  /** Добавление подходов и «Завершить упражнение». По умолчанию = canEdit. */
  allowRunActions?: boolean;
  busy: boolean;
  pendingOpenSetId?: string | null;
  onPendingOpenConsumed?: () => void;
  onConfirm: (input: {
    set: StrengthSet;
    weightKg: number | null;
    reps: number;
    rirSelection?: RirSelection;
    isCorrection: boolean;
  }) => void;
  onAddWorking: () => void;
  onAddWarmup: () => void;
  onUnconfirm: (setId: string) => void;
  onDelete: (setId: string) => void;
  onChangeWeightMode: (mode: WeightAccountingMode) => void;
  onCompleteExercise: () => void;
};

function confirmDelete(onDelete: (id: string) => void, setId: string) {
  Alert.alert('Удалить подход?', 'Фактический результат этого подхода будет удалён.', [
    { text: 'Отмена', style: 'cancel' },
    { text: 'Удалить', style: 'destructive', onPress: () => onDelete(setId) },
  ]);
}

export function StrengthSetsPanel(props: StrengthSetsPanelProps) {
  const {
    sets,
    plannedWorking,
    weightStepKg,
    weightMode,
    canEdit,
    allowRunActions = canEdit,
    busy,
    pendingOpenSetId,
    onPendingOpenConsumed,
    onConfirm,
    onAddWorking,
    onAddWarmup,
    onUnconfirm,
    onDelete,
    onChangeWeightMode,
    onCompleteExercise,
  } = props;
  const { palette } = useResolvedTheme();
  const canRun = canEdit && allowRunActions;
  const labels = useMemo(() => buildDisplaySetLabels(sets), [sets]);
  const summary = useMemo(
    () => summarizeSetCounts(sets, plannedWorking),
    [sets, plannedWorking],
  );

  const [editorSetId, setEditorSetId] = useState<string | null>(null);
  const [correctionMode, setCorrectionMode] = useState(false);
  const [weightText, setWeightText] = useState('');
  const [repsText, setRepsText] = useState('');
  const [rirSelection, setRirSelection] = useState<RirSelection>('none');

  const editorSet = editorSetId ? sets.find((set) => set.id === editorSetId) ?? null : null;

  useEffect(() => {
    if (!pendingOpenSetId || !canEdit) {
      return;
    }
    const target = sets.find((set) => set.id === pendingOpenSetId);
    if (!target || target.status === 'CONFIRMED') {
      onPendingOpenConsumed?.();
      return;
    }
    fillEditor(target, false);
    onPendingOpenConsumed?.();
  }, [pendingOpenSetId, sets, canEdit, onPendingOpenConsumed]);

  function fillEditor(set: StrengthSet, asCorrection: boolean) {
    setEditorSetId(set.id);
    setCorrectionMode(asCorrection);
    setWeightText(formatWeightInput(set.actualWeightKg ?? set.planWeightKg));
    setRepsText(
      set.actualReps != null
        ? String(set.actualReps)
        : set.planMinReps != null
          ? String(set.planMinReps)
          : '',
    );
    setRirSelection('none');
  }

  function openEditor(set: StrengthSet) {
    if (!canEdit) {
      return;
    }
    if (set.status === 'CONFIRMED') {
      Alert.alert(
        'Исправить результат?',
        'Подход уже подтверждён. Изменение будет записано как корректировка.',
        [
          { text: 'Отмена', style: 'cancel' },
          {
            text: 'Исправить',
            onPress: () => fillEditor(set, true),
          },
        ],
      );
      return;
    }
    if (!canRun) {
      Alert.alert(
        'Сначала продолжите упражнение',
        'Чтобы добавить или подтвердить новый подход, нажмите «Продолжить упражнение».',
      );
      return;
    }
    fillEditor(set, false);
  }

  function closeEditor() {
    setEditorSetId(null);
    setCorrectionMode(false);
  }

  function confirmFromEditor() {
    if (!editorSet) {
      return;
    }
    const weight = parseWeightInput(weightText);
    if (weight !== null && Number.isNaN(weight)) {
      Alert.alert('Проверьте вес', 'Укажите корректное число или оставьте поле пустым.');
      return;
    }
    const reps = Number.parseInt(repsText.trim(), 10);
    if (!Number.isFinite(reps) || reps < 1) {
      Alert.alert('Проверьте повторения', 'Укажите положительное целое число.');
      return;
    }
    onConfirm({
      set: editorSet,
      weightKg: weight,
      reps,
      rirSelection,
      isCorrection: correctionMode || editorSet.status === 'CONFIRMED',
    });
    closeEditor();
  }

  function quickConfirm(set: StrengthSet) {
    if (set.status === 'CONFIRMED' || !canRun) {
      return;
    }
    const weight = set.actualWeightKg ?? set.planWeightKg;
    const reps = set.actualReps ?? set.planMinReps;
    if (reps == null || reps < 1) {
      openEditor(set);
      return;
    }
    if (
      weight == null &&
      weightMode !== 'BODYWEIGHT' &&
      weightMode !== 'COUNTERWEIGHT'
    ) {
      openEditor(set);
      return;
    }
    onConfirm({ set, weightKg: weight, reps, isCorrection: false });
  }

  const ordered = useMemo(
    () => [...sets].sort((a, b) => a.setIndex - b.setIndex),
    [sets],
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.tableHeader}>
        <Text style={[styles.colNo, styles.headerText, { color: palette.textMuted }]}>№</Text>
        <Text style={[styles.colWeight, styles.headerText, { color: palette.textMuted }]}>
          Вес, кг
        </Text>
        <Text style={[styles.colReps, styles.headerText, { color: palette.textMuted }]}>
          Повторы
        </Text>
        <Text style={[styles.colFact, styles.headerText, { color: palette.textMuted }]}>
          Факт
        </Text>
        <View style={styles.colMenu} />
      </View>

      {ordered.map((set) => {
        const confirmed = set.status === 'CONFIRMED';
        const label = labels.get(set.id) ?? String(set.setIndex);
        const isWarmup = set.setType === 'WARMUP';
        const weightValue = confirmed
          ? set.actualWeightKg
          : (set.actualWeightKg ?? set.planWeightKg);
        const repsValue = confirmed
          ? set.actualReps
          : (set.actualReps ?? set.planMinReps);
        const isEditing = editorSetId === set.id;

        return (
          <View
            key={set.id}
            style={[
              styles.row,
              isEditing ? { backgroundColor: palette.background, borderRadius: 8 } : null,
            ]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Подход ${label}`}
              onPress={() => openEditor(set)}
              style={styles.rowPress}>
              <Text
                style={[
                  styles.colNo,
                  {
                    color: isWarmup ? '#A78BFA' : palette.text,
                    fontWeight: isWarmup ? '700' : '500',
                  },
                ]}>
                {label}
              </Text>
              <Text style={[styles.colWeight, { color: palette.text }]}>
                {weightValue ?? '—'}
              </Text>
              <Text style={[styles.colReps, { color: palette.text }]}>
                {repsValue ?? '—'}
              </Text>
              <View style={styles.colFact}>
                {confirmed ? (
                  <MaterialCommunityIcons name="check" size={18} color={palette.success} />
                ) : canEdit ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Подтвердить подход"
                    hitSlop={8}
                    onPress={() => quickConfirm(set)}
                    style={styles.quickCheck}>
                    <MaterialCommunityIcons
                      name="check-circle-outline"
                      size={22}
                      color={palette.primary}
                    />
                  </Pressable>
                ) : (
                  <Text style={{ color: palette.textMuted }}>—</Text>
                )}
              </View>
            </Pressable>
            <View style={styles.colMenu}>
              {canEdit ? (
                <OverflowMenu
                  accessibilityLabel={`Меню подхода ${label}`}
                  items={[
                    {
                      key: 'edit',
                      title: confirmed ? 'Исправить результат' : 'Изменить',
                      onPress: () => openEditor(set),
                    },
                    ...(confirmed
                      ? [
                          {
                            key: 'unconfirm',
                            title: 'Отменить подтверждение',
                            onPress: () => onUnconfirm(set.id),
                          },
                        ]
                      : []),
                    {
                      key: 'delete',
                      title: 'Удалить подход',
                      destructive: true,
                      onPress: () => confirmDelete(onDelete, set.id),
                    },
                  ]}
                />
              ) : null}
            </View>
          </View>
        );
      })}

      <View style={styles.summaryWrap}>
        <View style={styles.summaryBlocks}>
          <View
            style={[
              styles.summaryBlock,
              { backgroundColor: palette.background, borderColor: palette.border },
            ]}>
            <Text style={[styles.summaryValue, { color: palette.text }]}>
              {summary.planValue}
            </Text>
            <Text style={[styles.summaryCaption, { color: palette.textMuted }]}>
              {summary.planCaption}
            </Text>
          </View>
          {summary.plannedWorking != null ? (
            <View
              style={[
                styles.summaryBlock,
                { backgroundColor: palette.background, borderColor: palette.border },
              ]}>
              <Text style={[styles.summaryValue, { color: palette.text }]}>
                {summary.extraValue}
              </Text>
              <Text style={[styles.summaryCaption, { color: palette.textMuted }]}>
                Дополнительно
              </Text>
            </View>
          ) : null}
          <View
            style={[
              styles.summaryBlock,
              { backgroundColor: palette.background, borderColor: palette.border },
            ]}>
            <Text style={[styles.summaryValue, { color: palette.text }]}>
              {summary.warmupValue}
            </Text>
            <Text style={[styles.summaryCaption, { color: palette.textMuted }]}>
              Разминка
            </Text>
          </View>
        </View>
        <Text
          variant="bodySmall"
          style={{ color: palette.textMuted, textAlign: 'center' }}>
          {summary.totalLabel}
        </Text>
      </View>

      {editorSet && canEdit ? (
        <View
          style={[
            styles.editor,
            { backgroundColor: palette.background, borderColor: palette.border },
          ]}>
          <View style={styles.editorHeader}>
            <View style={{ flex: 1 }}>
              <Text variant="titleSmall" style={{ color: palette.text }}>
                {editorSet.setType === 'WARMUP' ? 'Разминочный' : 'Рабочий'} подход №
                {labels.get(editorSet.id)}
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                {weightMode === 'UNSUPPORTED'
                  ? 'Укажите способ учёта веса в меню'
                  : WEIGHT_ACCOUNTING_MODE_LABEL[weightMode]}
              </Text>
            </View>
            <OverflowMenu
              accessibilityLabel="Параметры подхода"
              items={[
                {
                  key: 'rir',
                  title: `RIR: ${RIR_OPTIONS.find((o) => o.value === rirSelection)?.label ?? '—'}`,
                  onPress: () => {
                    Alert.alert(RIR_TERM_HINT, 'Выберите запас повторений', [
                      ...RIR_OPTIONS.map((option) => ({
                        text: option.label,
                        onPress: () => setRirSelection(option.value),
                      })),
                      { text: 'Отмена', style: 'cancel' as const },
                    ]);
                  },
                },
                {
                  key: 'mode',
                  title: 'Способ учёта веса',
                  onPress: () => {
                    const modes: WeightAccountingMode[] = [
                      'PER_DUMBBELL',
                      'PAIR_TOTAL',
                      'STACK',
                      'BARBELL_WITH_BAR',
                      'ADDED_WEIGHT',
                      'BODYWEIGHT',
                      'COUNTERWEIGHT',
                    ];
                    Alert.alert('Способ учёта веса', undefined, [
                      ...modes.map((mode) => ({
                        text: WEIGHT_ACCOUNTING_MODE_LABEL[mode],
                        onPress: () => onChangeWeightMode(mode),
                      })),
                      { text: 'Отмена', style: 'cancel' as const },
                    ]);
                  },
                },
                {
                  key: 'cancel-edit',
                  title: 'Закрыть редактор',
                  onPress: closeEditor,
                },
              ]}
            />
          </View>

          <View style={styles.editorFields}>
            <View style={styles.editorCol}>
              <Text variant="labelLarge" style={{ color: palette.textMuted }}>
                Вес, кг
              </Text>
              <TextInput
                mode="outlined"
                dense
                keyboardType="decimal-pad"
                value={weightText}
                onChangeText={setWeightText}
                style={styles.editorInput}
                outlineColor={palette.border}
                activeOutlineColor={palette.primary}
                textColor={palette.text}
              />
              <View style={styles.stepButtons}>
                <Button
                  mode="outlined"
                  compact
                  disabled={busy}
                  style={styles.stepBtn}
                  onPress={() => {
                    const current = parseWeightInput(weightText);
                    const next = nextWeightOnStep({
                      current: current !== null && !Number.isNaN(current) ? current : null,
                      direction: -1,
                      stepKg: weightStepKg,
                    });
                    setWeightText(formatWeightInput(next));
                  }}>
                  −
                </Button>
                <Button
                  mode="outlined"
                  compact
                  disabled={busy}
                  style={styles.stepBtn}
                  onPress={() => {
                    const current = parseWeightInput(weightText);
                    const next = nextWeightOnStep({
                      current: current !== null && !Number.isNaN(current) ? current : null,
                      direction: 1,
                      stepKg: weightStepKg,
                    });
                    setWeightText(formatWeightInput(next));
                  }}>
                  +
                </Button>
              </View>
            </View>
            <View style={styles.editorCol}>
              <Text variant="labelLarge" style={{ color: palette.textMuted }}>
                Повторения
              </Text>
              <TextInput
                mode="outlined"
                dense
                keyboardType="number-pad"
                value={repsText}
                onChangeText={setRepsText}
                style={styles.editorInput}
                outlineColor={palette.border}
                activeOutlineColor={palette.primary}
                textColor={palette.text}
              />
              <View style={styles.stepButtons}>
                <Button
                  mode="outlined"
                  compact
                  disabled={busy}
                  style={styles.stepBtn}
                  onPress={() => {
                    const current = Number.parseInt(repsText || '0', 10);
                    setRepsText(
                      String(Math.max(1, (Number.isFinite(current) ? current : 1) - 1)),
                    );
                  }}>
                  −
                </Button>
                <Button
                  mode="outlined"
                  compact
                  disabled={busy}
                  style={styles.stepBtn}
                  onPress={() => {
                    const current = Number.parseInt(repsText || '0', 10);
                    setRepsText(
                      String(Math.max(1, (Number.isFinite(current) ? current : 0) + 1)),
                    );
                  }}>
                  +
                </Button>
              </View>
            </View>
          </View>

          <Button
            mode="contained"
            icon="check"
            disabled={busy}
            onPress={confirmFromEditor}
            contentStyle={{ minHeight: 48 }}>
            {correctionMode ? 'Сохранить исправление' : 'Подтвердить подход'}
          </Button>
        </View>
      ) : null}

      {canRun && !editorSet ? (
        <View style={styles.actions}>
          <Button mode="outlined" disabled={busy} onPress={onAddWarmup} style={styles.half}>
            + Разминка
          </Button>
          <Button mode="outlined" disabled={busy} onPress={onAddWorking} style={styles.half}>
            + Подход
          </Button>
        </View>
      ) : null}

      {canRun ? (
        <Button
          mode="contained"
          disabled={busy}
          onPress={onCompleteExercise}
          contentStyle={{ minHeight: 48 }}>
          Завершить упражнение
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  tableHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 32,
    paddingHorizontal: 4,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 48,
    paddingHorizontal: 2,
  },
  rowPress: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    minHeight: 48,
  },
  headerText: { fontSize: 12, fontWeight: '600' },
  colNo: { width: 40, textAlign: 'left' },
  colWeight: { flex: 1, textAlign: 'center' },
  colReps: { flex: 1, textAlign: 'center' },
  colFact: { width: 40, alignItems: 'center', justifyContent: 'center' },
  colMenu: { width: 44, alignItems: 'flex-end' },
  quickCheck: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryWrap: { gap: 8 },
  summaryBlocks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  summaryBlock: {
    borderRadius: 10,
    borderWidth: 1,
    flexGrow: 1,
    minWidth: 96,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: '700',
  },
  summaryCaption: {
    fontSize: 12,
    marginTop: 2,
  },
  editor: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
    padding: 12,
  },
  editorHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  editorFields: { flexDirection: 'row', gap: 12 },
  editorCol: { flex: 1, gap: 6, minWidth: 0 },
  editorInput: { backgroundColor: 'transparent' },
  stepButtons: { flexDirection: 'row', gap: 8 },
  stepBtn: { flex: 1 },
  actions: { flexDirection: 'row', gap: 8 },
  half: { flex: 1 },
});
