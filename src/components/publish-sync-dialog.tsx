import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Dialog, Portal, RadioButton, Text } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';

import { DateInput } from '@/components/date-input';
import {
  previewPublishSync,
  publishProgramWithCalendarSync,
  type PublishPreview,
  type PublishSyncMode,
} from '@/features/programs/publish-with-sync';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { toLocalDateString } from '@/utils/datetime';
import { errorMessage } from '@/utils/error-message';

type PublishSyncDialogProps = {
  visible: boolean;
  programId: string;
  onDismiss: () => void;
  onPublished: () => void;
};

export function PublishSyncDialog({
  visible,
  programId,
  onDismiss,
  onPublished,
}: PublishSyncDialogProps) {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [preview, setPreview] = useState<PublishPreview | null>(null);
  const [mode, setMode] = useState<PublishSyncMode>('all_future_from_today');
  const [fromDate, setFromDate] = useState<string | null>(toLocalDateString());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      return;
    }
    let cancelled = false;
    void previewPublishSync(db, programId, mode, fromDate ?? undefined)
      .then((data) => {
        if (!cancelled) {
          setPreview(data);
          setError(null);
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(errorMessage(loadError));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [db, fromDate, mode, programId, visible]);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await publishProgramWithCalendarSync(db, {
        programId,
        mode,
        fromLocalDate: fromDate ?? undefined,
        removedDayAction: 'exclude',
      });
      onPublished();
      onDismiss();
    } catch (publishError) {
      setError(errorMessage(publishError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        <Dialog.Title>Опубликовать изменения</Dialog.Title>
        <Dialog.ScrollArea style={styles.scroll}>
          <ScrollView contentContainerStyle={styles.body}>
            {preview ? (
              <>
                <Text variant="bodyMedium" style={{ color: palette.text }}>
                  {preview.currentVersionNumber === null
                    ? `Новая версия №${preview.nextVersionNumber}`
                    : `Версия ${preview.currentVersionNumber} → ${preview.nextVersionNumber}`}
                </Text>
                <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                  {`Дней в новой версии: ${preview.affectedTemplateCount}. Будущих слотов к обновлению: ${preview.updatableWorkoutCount}.`}
                </Text>
                {preview.changeSummary.map((line) => (
                  <Text key={line} variant="bodySmall" style={{ color: palette.textMuted }}>
                    • {line}
                  </Text>
                ))}
                {preview.removedLogicalDays.length > 0 ? (
                  <Text variant="bodySmall" style={{ color: palette.warning }}>
                    Удалённые дни будут исключены из будущих слотов (не как отмена тренировки).
                  </Text>
                ) : null}
              </>
            ) : (
              <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                Загрузка предварительного результата…
              </Text>
            )}

            <RadioButton.Group
              onValueChange={(value) => setMode(value as PublishSyncMode)}
              value={mode}>
              <RadioButton.Item
                label="Обновить все будущие с сегодня"
                value="all_future_from_today"
                labelStyle={{ color: palette.text }}
              />
              <RadioButton.Item
                label="Обновить начиная с даты"
                value="from_date"
                labelStyle={{ color: palette.text }}
              />
              <RadioButton.Item
                label="Только опубликовать, календарь не трогать"
                value="publish_only"
                labelStyle={{ color: palette.text }}
              />
            </RadioButton.Group>
            {mode === 'publish_only' ? (
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                Уже запланированные тренировки останутся на предыдущей версии.
              </Text>
            ) : null}
            {mode === 'from_date' ? (
              <DateInput label="С даты" value={fromDate} onChange={setFromDate} />
            ) : null}
            {error ? (
              <Text variant="bodyMedium" style={{ color: palette.error }}>
                {error}
              </Text>
            ) : null}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Отмена</Button>
          <Button loading={busy} disabled={busy || !preview} onPress={() => void confirm()}>
            Опубликовать
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  scroll: {
    maxHeight: 460,
  },
  body: {
    gap: 10,
    paddingBottom: 8,
    paddingHorizontal: 24,
  },
});
