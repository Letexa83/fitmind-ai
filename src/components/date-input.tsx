import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Button, Dialog, Portal, Text, TextInput } from 'react-native-paper';

import { FormField } from '@/components/form-field';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import {
  formatDisplayDate,
  localDateToStorageDate,
  maskDisplayDateInput,
  parseDisplayDate,
  storageDateToLocalDate,
  tryParseDisplayDate,
} from '@/utils/display-date';
import { toLocalDateString } from '@/utils/datetime';

type DateInputProps = {
  label: string;
  value: string | null;
  onChange: (storageDate: string | null) => void;
  optional?: boolean;
  error?: string;
  helperText?: string;
  minimumDate?: string | null;
  maximumDate?: string | null;
  disabled?: boolean;
};

export function DateInput({
  label,
  value,
  onChange,
  optional = false,
  error,
  helperText,
  minimumDate = null,
  maximumDate = null,
  disabled = false,
}: DateInputProps) {
  const { palette } = useResolvedTheme();
  const [draft, setDraft] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const text = draft ?? (value ? formatDisplayDate(value) : '');

  const pickerValue = useMemo(() => {
    if (value) {
      return storageDateToLocalDate(value);
    }
    const parsed = tryParseDisplayDate(text);
    if (parsed) {
      return storageDateToLocalDate(parsed);
    }
    return storageDateToLocalDate(toLocalDateString());
  }, [text, value]);

  function syncFromText(nextText: string) {
    const masked = maskDisplayDateInput(nextText);
    setDraft(masked);
    setLocalError(null);

    if (masked.length === 0) {
      if (optional) {
        setDraft(null);
        onChange(null);
      }
      return;
    }

    if (masked.length < 10) {
      return;
    }

    try {
      const storage = parseDisplayDate(masked);
      setDraft(null);
      onChange(storage);
    } catch (parseError) {
      setLocalError(parseError instanceof Error ? parseError.message : 'Некорректная дата.');
    }
  }

  function applyStorageDate(storage: string) {
    setDraft(null);
    setLocalError(null);
    onChange(storage);
  }

  function onPickerChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') {
      setPickerOpen(false);
    }
    if (event.type === 'dismissed' || !selected) {
      return;
    }
    applyStorageDate(localDateToStorageDate(selected));
    if (Platform.OS === 'ios') {
      setPickerOpen(false);
    }
  }

  const shownError = error ?? localError ?? undefined;
  const help =
    helperText ??
    (optional ? 'Необязательно. Формат ДД-ММ-ГГГГ.' : 'Формат ДД-ММ-ГГГГ, например 04-12-2026.');

  return (
    <View style={styles.wrap}>
      <FormField
        label={label}
        value={text}
        onChangeText={syncFromText}
        placeholder="ДД-ММ-ГГГГ"
        error={shownError}
        helperText={help}
        keyboardType="number-pad"
        editable={!disabled}
        right={
          <TextInput.Icon
            disabled={disabled}
            icon="calendar"
            onPress={() => setPickerOpen(true)}
            forceTextInputFocus={false}
          />
        }
      />
      {optional && value ? (
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={() => {
            setDraft(null);
            setLocalError(null);
            onChange(null);
          }}>
          <Text variant="labelLarge" style={{ color: palette.primary }}>
            Очистить дату
          </Text>
        </Pressable>
      ) : null}

      {Platform.OS === 'android' && pickerOpen ? (
        <DateTimePicker
          value={pickerValue}
          mode="date"
          display="calendar"
          firstDayOfWeek={1}
          minimumDate={minimumDate ? storageDateToLocalDate(minimumDate) : undefined}
          maximumDate={maximumDate ? storageDateToLocalDate(maximumDate) : undefined}
          onChange={onPickerChange}
        />
      ) : null}

      {Platform.OS === 'ios' ? (
        <Portal>
          <Dialog visible={pickerOpen} onDismiss={() => setPickerOpen(false)}>
            <Dialog.Title>{label}</Dialog.Title>
            <Dialog.Content>
              <DateTimePicker
                value={pickerValue}
                mode="date"
                display="spinner"
                minimumDate={minimumDate ? storageDateToLocalDate(minimumDate) : undefined}
                maximumDate={maximumDate ? storageDateToLocalDate(maximumDate) : undefined}
                onChange={onPickerChange}
              />
            </Dialog.Content>
            <Dialog.Actions>
              <Button
                onPress={() => {
                  applyStorageDate(toLocalDateString());
                  setPickerOpen(false);
                }}>
                Сегодня
              </Button>
              <Button onPress={() => setPickerOpen(false)}>Готово</Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      ) : null}

      {Platform.OS === 'android' && pickerOpen ? null : null}
      {Platform.OS === 'android' ? (
        <View style={styles.androidQuick}>
          <Button
            compact
            mode="text"
            disabled={disabled}
            onPress={() => applyStorageDate(toLocalDateString())}>
            Сегодня
          </Button>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 4,
  },
  androidQuick: {
    alignItems: 'flex-start',
    marginTop: -4,
  },
});
