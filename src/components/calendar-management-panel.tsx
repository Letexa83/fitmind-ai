import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import {
  applyClearFuture,
  deleteCycleCompletely,
  diagnoseCalendar,
  previewClearFuture,
  type CalendarDiagnostics,
} from '@/features/planning/cycle-admin';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { toLocalDateString } from '@/utils/datetime';
import { errorMessage } from '@/utils/error-message';

type CalendarManagementPanelProps = {
  onChanged?: () => void;
};

export function CalendarManagementPanel({ onChanged }: CalendarManagementPanelProps) {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [diagnostics, setDiagnostics] = useState<CalendarDiagnostics | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setDiagnostics(await diagnoseCalendar(db));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void refresh().catch((error: unknown) => setMessage(errorMessage(error)));
    }, [refresh]),
  );

  async function clearAllFuture() {
    setBusy(true);
    try {
      const preview = await previewClearFuture(db, {
        scope: 'all',
        fromLocalDate: toLocalDateString(),
      });
      Alert.alert(
        'Очистить будущее расписание?',
        `${preview.summary}\nИсключённые слоты останутся в базе и заблокируют повторную генерацию. Значимая история сохранится.`,
        [
          { text: 'Отмена', style: 'cancel' },
          {
            text: 'Очистить',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                const result = await applyClearFuture(db, {
                  scope: 'all',
                  fromLocalDate: preview.fromLocalDate,
                  expectedExcludeCount: preview.excludeCount,
                });
                setMessage(`Очищено. Исключено слотов: ${result.excludedCount}.`);
                await refresh();
                onChanged?.();
              })().catch((error: unknown) => setMessage(errorMessage(error)));
            },
          },
        ],
      );
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function deleteSafeCycles() {
    if (!diagnostics || diagnostics.safeDeleteCycleIds.length === 0) {
      return;
    }
    Alert.alert(
      'Удалить ошибочные циклы?',
      `Безопасно удалить циклов: ${diagnostics.safeDeleteCycleIds.length}. Программы и упражнения сохранятся.`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setBusy(true);
              try {
                let deleted = 0;
                for (const cycleId of diagnostics.safeDeleteCycleIds) {
                  const result = await deleteCycleCompletely(db, cycleId);
                  deleted += result.deletedWorkouts;
                }
                setMessage(`Удалены ошибочные циклы. Слотов: ${deleted}.`);
                await refresh();
                onChanged?.();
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

  return (
    <View style={styles.block}>
      <Text variant="titleSmall" style={{ color: palette.text }}>
        Диагностика и очистка календаря
      </Text>
      <Text variant="bodySmall" style={{ color: palette.textMuted }}>
        Служебный раздел для исправления ошибок планирования после тестирования.
      </Text>
      {diagnostics ? (
        <>
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            {`Программ: ${diagnostics.programCount}. Циклов: ${diagnostics.cycleCount}. Действующих слотов: ${diagnostics.activeWorkoutCount}. Исключённых: ${diagnostics.excludedCount}. Снятых циклов: ${diagnostics.cancelledCycles}.`}
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            {`Подозрительных групп совпадающих циклов: ${diagnostics.suspiciousCycleGroups.length}. Можно безопасно удалить циклов: ${diagnostics.safeDeleteCycleIds.length}.`}
          </Text>
          {diagnostics.suspiciousCycleGroups.map((group) => (
            <Text key={group.programId} variant="bodySmall" style={{ color: palette.warning }}>
              {`«${group.programName}»: совпадающих дат между циклами — ${group.overlapDates}.`}
            </Text>
          ))}
        </>
      ) : (
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          Загрузка диагностики…
        </Text>
      )}
      {message ? (
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          {message}
        </Text>
      ) : null}
      <Button mode="outlined" disabled={busy} onPress={() => void refresh()}>
        Обновить диагностику
      </Button>
      <Button
        mode="outlined"
        disabled={busy || !diagnostics?.safeDeleteCycleIds.length}
        onPress={() => void deleteSafeCycles()}>
        Удалить безопасные ошибочные циклы
      </Button>
      <Button mode="contained" disabled={busy} onPress={() => void clearAllFuture()}>
        Очистить будущее расписание
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 8,
  },
});
