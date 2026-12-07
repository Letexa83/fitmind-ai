import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Checkbox, Dialog, Portal, RadioButton, Text } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';

import { DateInput } from '@/components/date-input';
import { FormField } from '@/components/form-field';
import type { PlanningApplyMode } from '@/domain/planning/constants';
import { PLANNING_APPLY_MODE_LABEL } from '@/domain/planning/constants';
import {
  applyCyclePlan,
  loadSuggestedCycleStart,
  previewCyclePlan,
  type CyclePlanPreview,
} from '@/features/planning/plan-cycle';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { formatDisplayDate } from '@/utils/display-date';
import { errorMessage } from '@/utils/error-message';

type CyclePlanDialogProps = {
  visible: boolean;
  programId: string | null;
  initialDurationDays?: string;
  editExistingCycleId?: string | null;
  onDismiss: () => void;
  onApplied: (message: string) => void;
};

export function CyclePlanDialog({
  visible,
  programId,
  initialDurationDays = '30',
  editExistingCycleId = null,
  onDismiss,
  onApplied,
}: CyclePlanDialogProps) {
  if (!visible || !programId) {
    return null;
  }

  return (
    <CyclePlanDialogBody
      key={`${programId}:${editExistingCycleId ?? 'new'}:${initialDurationDays}`}
      programId={programId}
      initialDurationDays={initialDurationDays}
      editExistingCycleId={editExistingCycleId}
      onDismiss={onDismiss}
      onApplied={onApplied}
    />
  );
}

function CyclePlanDialogBody({
  programId,
  initialDurationDays,
  editExistingCycleId,
  onDismiss,
  onApplied,
}: {
  programId: string;
  initialDurationDays: string;
  editExistingCycleId: string | null;
  onDismiss: () => void;
  onApplied: (message: string) => void;
}) {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [mode, setMode] = useState<PlanningApplyMode>(
    editExistingCycleId ? 'replace' : 'continue',
  );
  const [startDate, setStartDate] = useState<string | null>(null);
  const [durationDays, setDurationDays] = useState(initialDurationDays);
  const [preview, setPreview] = useState<CyclePlanPreview | null>(null);
  const [suggestionNote, setSuggestionNote] = useState<string | null>(null);
  const [confirmConflicts, setConfirmConflicts] = useState(false);
  const [manualStart, setManualStart] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const appliedRef = useRef(false);
  const bootstrappedRef = useRef(false);

  useEffect(() => {
    if (bootstrappedRef.current) {
      return;
    }
    bootstrappedRef.current = true;
    let cancelled = false;
    void loadSuggestedCycleStart(db)
      .then((suggested) => {
        if (cancelled) {
          return;
        }
        setSuggestionNote(suggested.explanation);
        setStartDate(suggested.suggestedStartDate);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(errorMessage(loadError));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [db]);

  useEffect(() => {
    if (!startDate) {
      return;
    }
    const trimmed = durationDays.trim();
    const duration = trimmed.length > 0 ? Number(trimmed) : null;
    if (duration !== null && (!Number.isInteger(duration) || duration < 1 || duration > 730)) {
      return;
    }
    let cancelled = false;
    void previewCyclePlan(db, {
      programId,
      mode,
      startDate,
      durationDays: duration,
      editExistingCycleId: mode === 'replace' ? editExistingCycleId : null,
    })
      .then((data) => {
        if (!cancelled) {
          setPreview(data);
          setError(null);
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setPreview(null);
          setError(errorMessage(loadError));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [db, durationDays, editExistingCycleId, mode, programId, startDate]);

  async function recalculate() {
    setBusy(true);
    setError(null);
    try {
      const suggested = await loadSuggestedCycleStart(db);
      setSuggestionNote(suggested.explanation);
      setManualStart(false);
      setStartDate(suggested.suggestedStartDate);
    } catch (recalcError) {
      setError(errorMessage(recalcError));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!preview || !startDate || busy || appliedRef.current) {
      return;
    }
    const trimmed = durationDays.trim();
    const duration = trimmed.length > 0 ? Number(trimmed) : null;
    if (duration === null || !Number.isInteger(duration) || duration < 1 || duration > 730) {
      setError('Укажите длительность цикла: целое число дней от 1 до 730.');
      return;
    }
    if (preview.continueBlocked) {
      setError(preview.continueBlockReason);
      return;
    }
    appliedRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await applyCyclePlan(db, {
        programId,
        mode,
        startDate,
        durationDays: duration,
        confirmConflicts,
        expectedFingerprint: preview.fingerprint,
        editExistingCycleId: mode === 'replace' ? editExistingCycleId : null,
      });
      onApplied(result.message);
      onDismiss();
    } catch (applyError) {
      appliedRef.current = false;
      setError(errorMessage(applyError));
    } finally {
      setBusy(false);
    }
  }

  function changeMode(next: PlanningApplyMode) {
    setMode(next);
    setConfirmConflicts(false);
    if (!manualStart) {
      void loadSuggestedCycleStart(db).then((suggested) => {
        setSuggestionNote(suggested.explanation);
        setStartDate(suggested.suggestedStartDate);
      });
    }
  }

  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss}>
        <Dialog.Title>
          {editExistingCycleId ? 'Перепланировать цикл' : 'Планирование цикла'}
        </Dialog.Title>
        <Dialog.ScrollArea style={styles.scroll}>
          <ScrollView contentContainerStyle={styles.body}>
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              Предпросмотр только читает календарь и ничего не сохраняет. Цикл создаётся только после
              «Применить».
            </Text>
            {!editExistingCycleId ? (
              <RadioButton.Group
                onValueChange={(value) => changeMode(value as PlanningApplyMode)}
                value={mode}>
                {(Object.keys(PLANNING_APPLY_MODE_LABEL) as PlanningApplyMode[]).map((value) => (
                  <RadioButton.Item
                    key={value}
                    label={PLANNING_APPLY_MODE_LABEL[value]}
                    value={value}
                  />
                ))}
              </RadioButton.Group>
            ) : (
              <Text variant="bodyMedium" style={{ color: palette.text }}>
                Редактирование существующего цикла (режим «Заменить» для этого cycleId).
              </Text>
            )}

            {suggestionNote ? (
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                {suggestionNote}
              </Text>
            ) : null}

            <DateInput
              label="Дата начала цикла"
              value={startDate}
              onChange={(value) => {
                setManualStart(true);
                setStartDate(value);
              }}
            />
            <Button mode="outlined" onPress={() => void recalculate()} disabled={busy}>
              Рассчитать автоматически
            </Button>
            <FormField
              label="Продолжительность, дней"
              value={durationDays}
              onChangeText={(value) => setDurationDays(value.replace(/\D/g, ''))}
              keyboardType="numeric"
              helperText="Календарные дни цикла, включая дни отдыха."
            />

            {preview ? (
              <>
                <Text variant="titleSmall" style={{ color: palette.text }}>
                  Предпросмотр
                </Text>
                {preview.summaryLines.map((line) => (
                  <Text key={line} variant="bodySmall" style={{ color: palette.textMuted }}>
                    • {line}
                  </Text>
                ))}
                <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                  {`Добавить: ${preview.addCount}. Сохранить: ${preview.preserveCount}. Исключить: ${preview.excludeCount}.`}
                </Text>
                {preview.minAllowedStartDate && mode === 'continue' ? (
                  <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                    {`Минимальная дата для «Продолжить»: ${formatDisplayDate(preview.minAllowedStartDate)}.`}
                  </Text>
                ) : null}
                {preview.conflictsConfirmedRequired ? (
                  <Checkbox.Item
                    label="Подтверждаю несколько тренировок в одни дни"
                    status={confirmConflicts ? 'checked' : 'unchecked'}
                    onPress={() => setConfirmConflicts((value) => !value)}
                  />
                ) : null}
              </>
            ) : null}

            {error ? (
              <Text variant="bodySmall" style={{ color: palette.error }}>
                {error}
              </Text>
            ) : null}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss} disabled={busy}>
            Отмена
          </Button>
          <Button
            loading={busy}
            disabled={
              busy ||
              !preview ||
              preview.continueBlocked ||
              (preview.conflictsConfirmedRequired && !confirmConflicts)
            }
            onPress={() => void confirm()}>
            Применить
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  scroll: {
    maxHeight: 480,
  },
  body: {
    gap: 10,
    paddingBottom: 8,
  },
});
