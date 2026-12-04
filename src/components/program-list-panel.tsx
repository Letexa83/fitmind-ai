import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Menu, Portal, SegmentedButtons, Text } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { DateInput } from '@/components/date-input';
import { FormField } from '@/components/form-field';
import {
  getDraftProgramVersion,
  getLatestPublishedProgramVersion,
  getProgramVersionTree,
} from '@/database/repositories/program-versions-repository';
import { listPrograms } from '@/database/repositories/programs-repository';
import {
  countFutureExcludedWorkouts,
  countFuturePlannedWorkouts,
} from '@/database/repositories/scheduled-workouts-repository';
import {
  PROGRAM_SCHEDULE_MODE_LABEL,
  type ProgramScheduleMode,
} from '@/domain/programs/constants';
import type { Program } from '@/domain/programs/schemas';
import { activateProgram, createProgramWithDraft } from '@/features/programs/program-lifecycle';
import {
  archiveProgram,
  assessProgramDeletion,
  deleteProgramCompletely,
  duplicateProgram,
  rescheduleProgramCalendar,
  restoreActiveProgramCalendar,
  restoreProgramFromArchive,
  unpublishProgram,
} from '@/features/programs/program-admin';
import {
  PROGRAM_LIST_STATUS_LABEL,
  resolveProgramListStatus,
  type ProgramListStatusKind,
} from '@/features/programs/program-list-status';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { formatDisplayDate } from '@/utils/display-date';
import { toLocalDateString } from '@/utils/datetime';
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';

type ProgramRow = {
  program: Program;
  publishedVersion: number | null;
  hasDraft: boolean;
  dayCount: number;
  futureCount: number;
  excludedFutureCount: number;
  listStatus: ProgramListStatusKind;
};

export function ProgramListPanel() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [rows, setRows] = useState<ProgramRow[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [mode, setMode] = useState<ProgramScheduleMode>('fixed_weekly');
  const [perWeek, setPerWeek] = useState('3');
  const [startDate, setStartDate] = useState<string | null>(null);
  const [durationDays, setDurationDays] = useState('28');
  const [rescheduleStart, setRescheduleStart] = useState<string | null>(null);
  const [rescheduleDuration, setRescheduleDuration] = useState('28');
  const [reschedulePerWeek, setReschedulePerWeek] = useState('3');
  const [rescheduleMode, setRescheduleMode] = useState<ProgramScheduleMode>('fixed_weekly');

  const load = useCallback(async () => {
    const today = toLocalDateString();
    const programs = (await listPrograms(db, { includeArchived: true })).filter((program) =>
      showArchived ? program.isArchived : !program.isArchived,
    );
    const next: ProgramRow[] = [];
    for (const program of programs) {
      const published = await getLatestPublishedProgramVersion(db, program.id);
      const draft = await getDraftProgramVersion(db, program.id);
      const tree = published
        ? await getProgramVersionTree(db, published.id)
        : draft
          ? await getProgramVersionTree(db, draft.id)
          : null;
      next.push({
        program,
        publishedVersion: published?.versionNumber ?? null,
        hasDraft: draft !== null,
        dayCount: tree?.templates.length ?? 0,
        futureCount: await countFuturePlannedWorkouts(db, program.id, today).catch(() => 0),
        excludedFutureCount: await countFutureExcludedWorkouts(db, program.id, today).catch(
          () => 0,
        ),
        listStatus: resolveProgramListStatus(program, today),
      });
    }
    setRows(next);
  }, [db, showArchived]);

  function statusColor(kind: ProgramListStatusKind): string {
    if (kind === 'active') {
      return palette.success;
    }
    if (kind === 'finished') {
      return palette.warning;
    }
    return palette.error;
  }

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void load().catch((error: unknown) => {
        if (!cancelled) {
          setMessage(errorMessage(error));
        }
      });
      return () => {
        cancelled = true;
      };
    }, [load]),
  );

  async function runAction(programId: string, action: () => Promise<void>) {
    setBusyId(programId);
    setMenuId(null);
    setMessage(null);
    try {
      await action();
      await load();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusyId(null);
    }
  }

  async function create() {
    const target = Number(perWeek);
    if (!Number.isInteger(target) || target < 1 || target > 14) {
      setMessage('Тренировок в неделю: целое число от 1 до 14.');
      return;
    }
    const trimmedDuration = durationDays.trim();
    let duration: number | null = null;
    if (trimmedDuration.length > 0) {
      duration = Number(trimmedDuration);
      if (!Number.isInteger(duration) || duration < 1 || duration > 730) {
        setMessage('Длительность программы: целое число дней от 1 до 730.');
        return;
      }
    }

    setCreating(true);
    setMessage(null);
    try {
      const created = await createProgramWithDraft(db, {
        name,
        scheduleMode: mode,
        targetWorkoutsPerWeek: target,
        startDate,
        durationDays: duration,
        cycleLengthWeeks: duration !== null ? Math.max(1, Math.ceil(duration / 7)) : null,
      });
      setDialogOpen(false);
      setName('');
      setStartDate(null);
      setDurationDays('28');
      router.push(appHref(`/programs/${created.program.id}`));
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setCreating(false);
    }
  }

  function confirmDelete(program: Program) {
    void assessProgramDeletion(db, program.id).then((assessment) => {
      if (!assessment.canDelete) {
        Alert.alert(
          'Удаление недоступно',
          `У программы есть значимая история. Используйте архивирование.\n${assessment.reasons.join('\n')}`,
        );
        return;
      }
      Alert.alert(
        'Удалить программу?',
        `«${program.name}»\nВерсий: ${assessment.versionCount}\nСобытий календаря: ${assessment.scheduledCount}\nБудут удалены программа, версии и технические слоты календаря. Справочник упражнений сохранится.`,
        [
          { text: 'Отмена', style: 'cancel' },
          {
            text: 'Удалить',
            style: 'destructive',
            onPress: () => {
              void runAction(program.id, () => deleteProgramCompletely(db, program.id));
            },
          },
        ],
      );
    });
  }

  function openReschedule(program: Program) {
    setRescheduleId(program.id);
    setRescheduleStart(program.startDate);
    setRescheduleDuration(
      program.durationDays !== null
        ? String(program.durationDays)
        : program.cycleLengthWeeks !== null
          ? String(program.cycleLengthWeeks * 7)
          : '28',
    );
    setReschedulePerWeek(String(program.targetWorkoutsPerWeek));
    setRescheduleMode(program.scheduleMode);
    setMenuId(null);
  }

  async function applyReschedule() {
    if (!rescheduleId) {
      return;
    }
    const target = Number(reschedulePerWeek);
    if (!Number.isInteger(target) || target < 1 || target > 14) {
      setMessage('Тренировок в неделю: от 1 до 14.');
      return;
    }
    const trimmedDuration = rescheduleDuration.trim();
    let duration: number | null = null;
    if (trimmedDuration.length > 0) {
      duration = Number(trimmedDuration);
      if (!Number.isInteger(duration) || duration < 1 || duration > 730) {
        setMessage('Длительность программы: целое число дней от 1 до 730.');
        return;
      }
    }
    await runAction(rescheduleId, async () => {
      const result = await rescheduleProgramCalendar(db, {
        programId: rescheduleId,
        startDate: rescheduleStart,
        durationDays: duration,
        targetWorkoutsPerWeek: target,
        scheduleMode: rescheduleMode,
        regenerate: true,
        preserveManualReschedules: true,
      });
      setMessage(result.message);
      setRescheduleId(null);
    });
  }

  return (
    <View style={styles.block}>
      <Button mode="contained" onPress={() => setDialogOpen(true)}>
        Новая программа
      </Button>
      <SegmentedButtons
        value={showArchived ? 'archived' : 'active'}
        onValueChange={(value) => setShowArchived(value === 'archived')}
        buttons={[
          { value: 'active', label: 'Текущие' },
          { value: 'archived', label: 'Архив' },
        ]}
      />
      {rows.length === 0 ? (
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Пока нет программ. Создайте программу, добавьте хотя бы один день и опубликуйте её.
        </Text>
      ) : null}
      {rows.map(
        ({
          program,
          publishedVersion,
          hasDraft,
          dayCount,
          futureCount,
          excludedFutureCount,
          listStatus,
        }) => (
        <View
          key={program.id}
          style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(appHref(`/programs/${program.id}`))}>
            <View style={styles.titleRow}>
              <View
                accessibilityLabel={PROGRAM_LIST_STATUS_LABEL[listStatus]}
                style={[styles.statusDot, { backgroundColor: statusColor(listStatus) }]}
              />
              <Text variant="titleMedium" style={{ color: palette.text, flex: 1 }}>
                {program.name}
              </Text>
              {hasDraft ? (
                <Text
                  accessibilityLabel={
                    publishedVersion !== null
                      ? 'Есть неопубликованные изменения'
                      : 'Черновик ещё не опубликован'
                  }
                  variant="titleMedium"
                  style={{ color: palette.warning, fontWeight: '700' }}>
                  !
                </Text>
              ) : null}
            </View>
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {PROGRAM_SCHEDULE_MODE_LABEL[program.scheduleMode]}
              {publishedVersion !== null ? ` · v${publishedVersion}` : ' · нет публикации'}
              {` · ${PROGRAM_LIST_STATUS_LABEL[listStatus]}`}
              {program.isArchived ? ' · архив' : ''}
              {hasDraft
                ? publishedVersion !== null
                  ? ' · неопубликованные изменения'
                  : ' · черновик не опубликован'
                : ''}
            </Text>
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {`Старт: ${program.startDate ? formatDisplayDate(program.startDate) : 'не задан'}`}
              {program.durationDays ? ` · длится ${program.durationDays} дн.` : ''}
              {` · тренир. дней: ${dayCount} · впереди: ${futureCount}`}
            </Text>
            {excludedFutureCount > 0 ? (
              <Text variant="bodySmall" style={{ color: palette.warning }}>
                {program.isActive
                  ? `В календаре исключено дней: ${excludedFutureCount}. Откройте «Восстановить календарь» или «Перепланировать календарь».`
                  : `В календаре исключено дней: ${excludedFutureCount}. Чтобы вернуть в график — активируйте программу (календарь перестроится) или перепланируйте.`}
              </Text>
            ) : null}
          </Pressable>
          <Menu
            visible={menuId === program.id}
            onDismiss={() => setMenuId(null)}
            anchor={
              <Button
                mode="outlined"
                disabled={busyId !== null}
                loading={busyId === program.id}
                onPress={() => setMenuId(program.id)}>
                Действия
              </Button>
            }>
            <Menu.Item
              onPress={() => {
                setMenuId(null);
                router.push(appHref(`/programs/${program.id}`));
              }}
              title="Открыть"
            />
            {!program.isArchived && !program.isActive && publishedVersion !== null ? (
              <Menu.Item
                onPress={() =>
                  void runAction(program.id, async () => {
                    const result = await activateProgram(db, program.id);
                    setMessage(result.message);
                  })
                }
                title="Активировать"
              />
            ) : null}
            {program.isActive && excludedFutureCount > 0 ? (
              <Menu.Item
                onPress={() =>
                  void runAction(program.id, async () => {
                    const result = await restoreActiveProgramCalendar(db, program.id);
                    setMessage(result.message);
                  })
                }
                title="Восстановить календарь"
              />
            ) : null}
            <Menu.Item
              onPress={() =>
                void runAction(program.id, async () => {
                  const copy = await duplicateProgram(db, program.id);
                  router.push(appHref(`/programs/${copy.program.id}`));
                })
              }
              title="Создать копию"
            />
            {!program.isArchived && publishedVersion !== null ? (
              <Menu.Item onPress={() => openReschedule(program)} title="Перепланировать календарь" />
            ) : null}
            {!program.isArchived && (program.isActive || publishedVersion !== null) ? (
              <Menu.Item
                onPress={() =>
                  void runAction(program.id, async () => {
                    const result = await unpublishProgram(db, program.id, { excludeFuture: true });
                    setMessage(
                      result.excludedCount > 0
                        ? `Программа снята с публикации. Из календаря убрано будущих тренировок: ${result.excludedCount}.`
                        : 'Программа снята с публикации. Будущих тренировок в календаре не было.',
                    );
                  })
                }
                title="Снять с публикации"
              />
            ) : null}
            {!program.isArchived ? (
              <Menu.Item
                onPress={() =>
                  void runAction(program.id, async () => {
                    const result = await archiveProgram(db, program.id, { excludeFuture: true });
                    setMessage(
                      result.excludedCount > 0
                        ? `Программа в архиве. Из календаря убрано будущих тренировок: ${result.excludedCount}.`
                        : 'Программа перенесена в архив.',
                    );
                  })
                }
                title="Архивировать"
              />
            ) : (
              <Menu.Item
                onPress={() =>
                  void runAction(program.id, () => restoreProgramFromArchive(db, program.id))
                }
                title="Восстановить"
              />
            )}
            <Menu.Item onPress={() => confirmDelete(program)} title="Удалить" />
          </Menu>
        </View>
      ))}
      {message ? (
        <Text
          variant="bodyMedium"
          style={{
            color:
              message.includes('не удалось') ||
              message.includes('Не удалось') ||
              message.includes('ошиб') ||
              message.includes('Ошиб') ||
              message.includes('недоступн') ||
              message.includes('Некоррект')
                ? palette.error
                : palette.text,
          }}>
          {message}
        </Text>
      ) : null}

      <Portal>
        <Dialog visible={dialogOpen} onDismiss={() => setDialogOpen(false)}>
          <Dialog.Title>Новая программа</Dialog.Title>
          <Dialog.ScrollArea style={styles.scrollArea}>
            <ScrollView contentContainerStyle={styles.dialogBody}>
              <FormField
                label="Название"
                value={name}
                onChangeText={setName}
                autoCapitalize="sentences"
              />
              <SegmentedButtons
                value={mode}
                onValueChange={(value) => setMode(value as ProgramScheduleMode)}
                buttons={[
                  { value: 'fixed_weekly', label: 'По дням' },
                  { value: 'floating', label: 'Плавающий' },
                ]}
              />
              <FormField
                label="Тренировок в неделю"
                value={perWeek}
                onChangeText={(value) => setPerWeek(value.replace(/\D/g, ''))}
                keyboardType="numeric"
              />
              <DateInput
                label="Дата старта"
                value={startDate}
                onChange={setStartDate}
                optional
                helperText="Необязательно. Раньше этой даты слоты не создаются."
              />
              <FormField
                label="Длительность программы, дней"
                value={durationDays}
                onChangeText={(value) => setDurationDays(value.replace(/\D/g, ''))}
                keyboardType="numeric"
                helperText="На сколько дней вперёд заполнять календарь. По умолчанию 28."
              />
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setDialogOpen(false)}>Закрыть</Button>
            <Button loading={creating} disabled={creating} onPress={() => void create()}>
              Создать
            </Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog visible={rescheduleId !== null} onDismiss={() => setRescheduleId(null)}>
          <Dialog.Title>Перепланировать календарь</Dialog.Title>
          <Dialog.ScrollArea style={styles.scrollArea}>
            <ScrollView contentContainerStyle={styles.dialogBody}>
              <DateInput
                label="Дата начала"
                value={rescheduleStart}
                onChange={setRescheduleStart}
                optional
              />
              <FormField
                label="Длительность программы, дней"
                value={rescheduleDuration}
                onChangeText={(value) => setRescheduleDuration(value.replace(/\D/g, ''))}
                keyboardType="numeric"
                helperText="Сколько дней заполнять календарь от старта (или от сегодня)."
              />
              <FormField
                label="Тренировок в неделю"
                value={reschedulePerWeek}
                onChangeText={(value) => setReschedulePerWeek(value.replace(/\D/g, ''))}
                keyboardType="numeric"
              />
              <SegmentedButtons
                value={rescheduleMode}
                onValueChange={(value) => setRescheduleMode(value as ProgramScheduleMode)}
                buttons={[
                  { value: 'fixed_weekly', label: 'По дням' },
                  { value: 'floating', label: 'Плавающий' },
                ]}
              />
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                Будущие автоматические тренировки будут пересозданы по новому расписанию. Ваши
                ручные переносы сохранятся. Отменённые и пропущенные дни не изменятся.
              </Text>
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setRescheduleId(null)}>Отмена</Button>
            <Button onPress={() => void applyReschedule()}>Применить</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 12,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  statusDot: {
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  scrollArea: {
    maxHeight: 420,
  },
  dialogBody: {
    gap: 12,
    paddingBottom: 8,
    paddingHorizontal: 24,
  },
});
