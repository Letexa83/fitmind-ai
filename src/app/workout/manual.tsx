import { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Stack, router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormField } from '@/components/form-field';
import { startManualSession } from '@/features/workout/start-manual-session';
import { shouldOfferReadiness } from '@/features/workout/readiness-flow';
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
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';

function parseDurationMinutes(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) {
    return null;
  }
  const minutes = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 24 * 60) {
    throw new Error('Продолжительность — от 0 до 1440 минут, либо пусто.');
  }
  return Math.round(minutes * 60);
}

export default function ManualWorkoutScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();
  const today = toLocalDateString();
  const defaultPast = useMemo(() => {
    const date = storageDateToLocalDate(today);
    date.setDate(date.getDate() - 1);
    return localDateToStorageDate(date);
  }, [today]);

  const [displayDate, setDisplayDate] = useState(formatDisplayDate(defaultPast));
  const [showPicker, setShowPicker] = useState(false);
  const [title, setTitle] = useState('');
  const [locationName, setLocationName] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('');
  const [comments, setComments] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleStart() {
    setBusy(true);
    setMessage(null);
    try {
      const localDate = parseDisplayDate(displayDate);
      const durationSeconds = parseDurationMinutes(durationMinutes);
      const result = await startManualSession(db, {
        localDate,
        title,
        locationName,
        comments,
        durationSeconds,
        today,
      });
      if (result.kind === 'blocked_other_open') {
        Alert.alert(
          'Есть открытая тренировка',
          `«${result.openSession.title}». Сначала завершите её.`,
          [
            { text: 'Отмена', style: 'cancel' },
            {
              text: 'К текущей',
              onPress: () => router.replace(appHref(`/workout/${result.openSession.id}`)),
            },
          ],
        );
        return;
      }
      const offerPre = await shouldOfferReadiness(db, result.session.id, 'PRE');
      if (offerPre) {
        router.replace(
          appHref(`/workout/readiness/${result.session.id}?phase=PRE`),
        );
      } else {
        router.replace(appHref(`/workout/${result.session.id}?mode=manual-entry`));
      }
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top + 56}>
      <Stack.Screen options={{ title: 'Задним числом' }} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Фактическая дата раньше сегодняшней. Календарное событие не создаётся. Таймер отдыха
          не запускается. Продолжительность — только если помните.
        </Text>

        <FormField
          label="Дата (ДД-ММ-ГГГГ)"
          value={displayDate}
          onChangeText={(value) => setDisplayDate(maskDisplayDateInput(value))}
          keyboardType="number-pad"
        />
        <Button mode="outlined" icon="calendar" onPress={() => setShowPicker(true)}>
          Выбрать в календаре
        </Button>
        {showPicker ? (
          <DateTimePicker
            value={
              tryParseDisplayDate(displayDate)
                ? storageDateToLocalDate(tryParseDisplayDate(displayDate)!)
                : storageDateToLocalDate(defaultPast)
            }
            mode="date"
            maximumDate={(() => {
              const max = storageDateToLocalDate(today);
              max.setDate(max.getDate() - 1);
              return max;
            })()}
            onChange={(_, date) => {
              setShowPicker(Platform.OS === 'ios');
              if (date) {
                setDisplayDate(formatDisplayDate(localDateToStorageDate(date)));
              }
            }}
          />
        ) : null}

        <FormField
          label="Название"
          value={title}
          onChangeText={setTitle}
          placeholder="Например: Тренировка А"
          autoCapitalize="sentences"
        />
        <FormField
          label="Место проведения"
          value={locationName}
          onChangeText={setLocationName}
          placeholder="Необязательно"
          autoCapitalize="sentences"
        />
        <FormField
          label="Продолжительность, мин"
          value={durationMinutes}
          onChangeText={setDurationMinutes}
          keyboardType="decimal"
          helperText="Оставьте пустым, если не помните. Не считается по времени заполнения."
        />
        <FormField
          label="Комментарий"
          value={comments}
          onChangeText={setComments}
          multiline
          autoCapitalize="sentences"
        />

        {message ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {message}
          </Text>
        ) : null}

        <Button mode="contained" loading={busy} disabled={busy} onPress={() => void handleStart()}>
          Далее: упражнения и результаты
        </Button>
        <Button mode="text" disabled={busy} onPress={() => router.back()}>
          Отмена
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 14, padding: 16 },
});
