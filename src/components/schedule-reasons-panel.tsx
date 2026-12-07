import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button, Text, TextInput } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import {
  deleteScheduleChangeReason,
  insertScheduleChangeReason,
  listScheduleChangeReasons,
} from '@/database/repositories/schedule-reasons-repository';
import type { ScheduleChangeReason } from '@/domain/schedule/schemas';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';
import { errorMessage } from '@/utils/error-message';

export function ScheduleReasonsPanel() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [rows, setRows] = useState<ScheduleChangeReason[]>([]);
  const [name, setName] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setRows(await listScheduleChangeReasons(db, { includeArchived: true }));
    setMessage(null);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void load().catch((error: unknown) => setMessage(errorMessage(error)));
    }, [load]),
  );

  async function addReason() {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setMessage('Укажите название причины (минимум 2 символа).');
      return;
    }
    setBusy(true);
    try {
      const now = nowIsoUtc();
      await insertScheduleChangeReason(db, {
        id: createId(),
        code: `USER_${Date.now()}`,
        name: trimmed,
        category: 'other',
        isSystem: false,
        isArchived: false,
        sortOrder: 900 + rows.length,
        createdAt: now,
        updatedAt: now,
      });
      setName('');
      await load();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete(reason: ScheduleChangeReason) {
    if (reason.isSystem) {
      Alert.alert('Системная причина', 'Системные причины нельзя удалить.');
      return;
    }
    Alert.alert('Удалить причину?', reason.name, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () => {
          void deleteScheduleChangeReason(db, reason.id)
            .then(load)
            .catch((error: unknown) => setMessage(errorMessage(error)));
        },
      },
    ]);
  }

  return (
    <View style={styles.block}>
      <Text variant="bodySmall" style={{ color: palette.textMuted }}>
        Причины используются при переносе и отмене тренировок. Системные записи защищены.
      </Text>
      <TextInput
        mode="outlined"
        label="Новая пользовательская причина"
        value={name}
        onChangeText={setName}
        outlineColor={palette.border}
        activeOutlineColor={palette.primary}
        textColor={palette.text}
        style={{ backgroundColor: palette.card }}
      />
      <Button mode="contained" loading={busy} disabled={busy} onPress={() => void addReason()}>
        Добавить
      </Button>
      {rows.map((reason) => (
        <View
          key={reason.id}
          style={[styles.row, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <View style={styles.rowText}>
            <Text variant="titleSmall" style={{ color: palette.text }}>
              {reason.name}
            </Text>
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {reason.isSystem ? 'Системная' : 'Пользовательская'}
              {reason.isArchived ? ' · архив' : ''}
            </Text>
          </View>
          {!reason.isSystem ? (
            <Button compact onPress={() => confirmDelete(reason)}>
              Удалить
            </Button>
          ) : null}
        </View>
      ))}
      {message ? (
        <Text variant="bodyMedium" style={{ color: palette.error }}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 12,
  },
  row: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    padding: 12,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
});
