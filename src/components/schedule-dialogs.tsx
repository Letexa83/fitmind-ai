import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Checkbox, Dialog, Portal, Text, TextInput } from 'react-native-paper';

import { DateInput } from '@/components/date-input';
import type { ScheduleChangeReason } from '@/domain/schedule/schemas';
import { addLocalDays } from '@/features/schedule/local-dates';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { formatDisplayDate } from '@/utils/display-date';
import { toLocalDateString } from '@/utils/datetime';

type RescheduleDialogProps = {
  visible: boolean;
  busy?: boolean;
  error?: string | null;
  onDismiss: () => void;
  onConfirm: (localDate: string) => void;
};

export function RescheduleDialog({
  visible,
  busy = false,
  error = null,
  onDismiss,
  onConfirm,
}: RescheduleDialogProps) {
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        {visible ? (
          <RescheduleDialogBody
            busy={busy}
            error={error}
            onDismiss={onDismiss}
            onConfirm={onConfirm}
          />
        ) : null}
      </Dialog>
    </Portal>
  );
}

function RescheduleDialogBody({
  busy = false,
  error = null,
  onDismiss,
  onConfirm,
}: Omit<RescheduleDialogProps, 'visible'>) {
  const { palette } = useResolvedTheme();
  const today = toLocalDateString();
  const tomorrow = addLocalDays(today, 1);
  const [date, setDate] = useState<string | null>(today);

  return (
    <>
      <Dialog.Title>Перенести тренировку</Dialog.Title>
      <Dialog.Content>
        <View style={styles.quickRow}>
          <Button mode="outlined" disabled={busy} onPress={() => onConfirm(today)}>
            Сегодня
          </Button>
          <Button mode="outlined" disabled={busy} onPress={() => onConfirm(tomorrow)}>
            Завтра
          </Button>
        </View>
        <DateInput label="Новая дата" value={date} onChange={setDate} />
        {error ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {error}
          </Text>
        ) : null}
      </Dialog.Content>
      <Dialog.Actions>
        <Button onPress={onDismiss}>Закрыть</Button>
        <Button
          loading={busy}
          disabled={busy || !date}
          onPress={() => {
            if (date) {
              onConfirm(date);
            }
          }}>
          Перенести
        </Button>
      </Dialog.Actions>
    </>
  );
}

type CancelDialogProps = {
  visible: boolean;
  busy?: boolean;
  error?: string | null;
  reasons: readonly ScheduleChangeReason[];
  allowAdvanceSequence: boolean;
  onDismiss: () => void;
  onConfirm: (input: { reasonIds: string[]; comment: string; advanceSequence: boolean }) => void;
};

export function CancelDialog(props: CancelDialogProps) {
  return (
    <Portal>
      <Dialog visible={props.visible} onDismiss={props.onDismiss}>
        {props.visible ? <CancelDialogBody {...props} /> : null}
      </Dialog>
    </Portal>
  );
}

function CancelDialogBody({
  busy = false,
  error = null,
  reasons,
  allowAdvanceSequence,
  onDismiss,
  onConfirm,
}: CancelDialogProps) {
  const { palette } = useResolvedTheme();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [advanceSequence, setAdvanceSequence] = useState(false);

  function toggleReason(reasonId: string) {
    setSelectedIds((current) =>
      current.includes(reasonId)
        ? current.filter((id) => id !== reasonId)
        : [...current, reasonId],
    );
  }

  return (
    <>
      <Dialog.Title>Отменить тренировку</Dialog.Title>
      <Dialog.ScrollArea style={styles.scrollArea}>
        <ScrollView contentContainerStyle={styles.dialogBody}>
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            Выберите хотя бы одну причину. Первая отмеченная — основная. Можно выбрать «Не хочу
            указывать причину».
          </Text>
          <View style={styles.chips}>
            {reasons.map((reason) => {
              const selected = selectedIds.includes(reason.id);
              const primary = selectedIds[0] === reason.id;
              return (
                <Button
                  key={reason.id}
                  compact
                  mode={selected ? 'contained' : 'outlined'}
                  accessibilityLabel={
                    primary ? `${reason.name}, основная причина` : reason.name
                  }
                  onPress={() => toggleReason(reason.id)}>
                  {primary ? `${reason.name} · основная` : reason.name}
                </Button>
              );
            })}
          </View>
          <TextInput
            mode="outlined"
            label="Комментарий"
            value={comment}
            onChangeText={setComment}
            multiline
          />
          {allowAdvanceSequence ? (
            <Checkbox.Item
              label="Сдвинуть очередь плавающего графика"
              status={advanceSequence ? 'checked' : 'unchecked'}
              onPress={() => setAdvanceSequence((value) => !value)}
              position="leading"
              labelStyle={{ color: palette.text }}
            />
          ) : null}
          {error ? (
            <Text variant="bodyMedium" style={{ color: palette.error }}>
              {error}
            </Text>
          ) : null}
        </ScrollView>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <Button onPress={onDismiss}>Не сейчас</Button>
        <Button
          loading={busy}
          disabled={busy || selectedIds.length === 0}
          onPress={() => onConfirm({ reasonIds: selectedIds, comment, advanceSequence })}>
          Отменить тренировку
        </Button>
      </Dialog.Actions>
    </>
  );
}

type FloatingScheduleDialogProps = {
  visible: boolean;
  busy?: boolean;
  error?: string | null;
  templateName: string | null;
  conflictCount?: number;
  onDismiss: () => void;
  onConfirm: (input: { localDate: string; advanceSequence: boolean }) => void;
  onPreviewDate?: (localDate: string) => void;
};

export function FloatingScheduleDialog(props: FloatingScheduleDialogProps) {
  return (
    <Portal>
      <Dialog visible={props.visible} onDismiss={props.onDismiss}>
        {props.visible ? <FloatingScheduleDialogBody {...props} /> : null}
      </Dialog>
    </Portal>
  );
}

function FloatingScheduleDialogBody({
  busy = false,
  error = null,
  templateName,
  conflictCount = 0,
  onDismiss,
  onConfirm,
  onPreviewDate,
}: FloatingScheduleDialogProps) {
  const { palette } = useResolvedTheme();
  const today = toLocalDateString();
  const tomorrow = addLocalDays(today, 1);
  const [date, setDate] = useState<string | null>(today);
  const [advanceSequence, setAdvanceSequence] = useState(true);

  return (
    <>
      <Dialog.Title>Запланировать тренировку</Dialog.Title>
      <Dialog.Content>
        <Text variant="bodyMedium" style={{ color: palette.text }}>
          {templateName
            ? `В очереди: ${templateName}`
            : 'Нет дня в очереди плавающего графика.'}
        </Text>
        <View style={styles.quickRow}>
          <Button
            mode="outlined"
            disabled={busy || !templateName}
            onPress={() => {
              onPreviewDate?.(today);
              onConfirm({ localDate: today, advanceSequence });
            }}>
            Сегодня
          </Button>
          <Button
            mode="outlined"
            disabled={busy || !templateName}
            onPress={() => {
              onPreviewDate?.(tomorrow);
              onConfirm({ localDate: tomorrow, advanceSequence });
            }}>
            Завтра
          </Button>
        </View>
        <DateInput
          label="Дата"
          value={date}
          onChange={(next) => {
            setDate(next);
            if (next) {
              onPreviewDate?.(next);
            }
          }}
          helperText="Плавающий график ставит дату только вручную. Формат ДД-ММ-ГГГГ."
        />
        <Checkbox.Item
          label="После планирования перейти к следующему дню"
          status={advanceSequence ? 'checked' : 'unchecked'}
          onPress={() => setAdvanceSequence((value) => !value)}
          position="leading"
          labelStyle={{ color: palette.text }}
        />
        {conflictCount > 0 ? (
          <Text variant="bodyMedium" style={{ color: palette.warning }}>
            {`На ${date ? formatDisplayDate(date) : 'эту дату'} уже есть ${conflictCount} тренировк${conflictCount === 1 ? 'а' : 'и'}. Можно оставить обе.`}
          </Text>
        ) : null}
        {error ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {error}
          </Text>
        ) : null}
      </Dialog.Content>
      <Dialog.Actions>
        <Button onPress={onDismiss}>Закрыть</Button>
        <Button
          loading={busy}
          disabled={busy || !templateName || !date}
          onPress={() => {
            if (date) {
              onConfirm({ localDate: date, advanceSequence });
            }
          }}>
          Запланировать
        </Button>
      </Dialog.Actions>
    </>
  );
}

const styles = StyleSheet.create({
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  scrollArea: {
    maxHeight: 420,
    paddingHorizontal: 0,
  },
  dialogBody: {
    gap: 12,
    paddingHorizontal: 24,
    paddingBottom: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});
