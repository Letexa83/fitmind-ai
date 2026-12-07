import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Portal, SegmentedButtons, Text } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { CyclePlanDialog } from '@/components/cycle-plan-dialog';
import { DateInput } from '@/components/date-input';
import { FormField } from '@/components/form-field';
import { PlanningCycleList } from '@/components/planning-cycle-list';
import { OverflowMenu } from '@/components/ui/overflow-menu';
import {
  getDraftProgramVersion,
  getLatestPublishedProgramVersion,
  getProgramVersionTree,
} from '@/database/repositories/program-versions-repository';
import { listPrograms } from '@/database/repositories/programs-repository';
import { countFuturePlannedWorkouts } from '@/database/repositories/scheduled-workouts-repository';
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
  restoreActiveProgramCalendar,
  restoreProgramFromArchive,
  unpublishProgram,
} from '@/features/programs/program-admin';
import {
  PROGRAM_LIST_STATUS_LABEL,
  resolveProgramListStatus,
  type ProgramListStatusKind,
} from '@/features/programs/program-list-status';
import {
  buildWeeklyScheduleGrid,
  countWeeklyAssignments,
  countWorkoutTypes,
  type WeeklyScheduleCell,
} from '@/features/programs/schedule-summary';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useAppStore } from '@/stores/app-store';
import { toLocalDateString } from '@/utils/datetime';
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';

type ProgramRow = {
  program: Program;
  publishedVersion: number | null;
  hasDraft: boolean;
  workoutTypeCount: number;
  weeklyAssignmentCount: number;
  upcomingCount: number;
  weeklyGrid: WeeklyScheduleCell[];
  listStatus: ProgramListStatusKind;
};

export function ProgramListPanel() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const weekStartsOn = useAppStore((state) => state.settings.weekStartsOn);
  const [rows, setRows] = useState<ProgramRow[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleInitialDuration, setRescheduleInitialDuration] = useState('30');
  const [cycleReloadToken, setCycleReloadToken] = useState(0);
  const [expandedProgramIds, setExpandedProgramIds] = useState<Set<string>>(() => new Set());
  const [name, setName] = useState('');
  const [mode, setMode] = useState<ProgramScheduleMode>('fixed_weekly');
  const [perWeek, setPerWeek] = useState('3');
  const [startDate, setStartDate] = useState<string | null>(null);
  const [durationDays, setDurationDays] = useState('28');

  function toggleProgramExpanded(programId: string) {
    setExpandedProgramIds((current) => {
      const next = new Set(current);
      if (next.has(programId)) {
        next.delete(programId);
      } else {
        next.add(programId);
      }
      return next;
    });
  }

  function bumpCycleLists() {
    setCycleReloadToken((value) => value + 1);
  }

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
      const templates = (tree?.templates ?? []).map((template) => ({
        name: template.name,
        weekdays: template.weekdays,
      }));
      next.push({
        program,
        publishedVersion: published?.versionNumber ?? null,
        hasDraft: draft !== null,
        workoutTypeCount: countWorkoutTypes(templates),
        weeklyAssignmentCount: countWeeklyAssignments(templates),
        upcomingCount: await countFuturePlannedWorkouts(db, program.id, today).catch(() => 0),
        weeklyGrid: buildWeeklyScheduleGrid(templates, weekStartsOn),
        listStatus: resolveProgramListStatus(program, today),
      });
    }
    setRows(next);
  }, [db, showArchived, weekStartsOn]);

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
      void load().catch((loadError: unknown) => {
        if (!cancelled) {
          setError(errorMessage(loadError));
        }
      });
      return () => {
        cancelled = true;
      };
    }, [load]),
  );

  async function runAction(programId: string, action: () => Promise<void>) {
    setBusyId(programId);
    setError(null);
    try {
      await action();
      await load();
      bumpCycleLists();
    } catch (actionError) {
      setError(errorMessage(actionError));
    } finally {
      setBusyId(null);
    }
  }

  async function create() {
    const target = Number(perWeek);
    if (!Number.isInteger(target) || target < 1 || target > 14) {
      setError('Цель: целое число тренировок в неделю от 1 до 14.');
      return;
    }
    const trimmedDuration = durationDays.trim();
    let duration: number | null = null;
    if (trimmedDuration.length > 0) {
      duration = Number(trimmedDuration);
      if (!Number.isInteger(duration) || duration < 1 || duration > 730) {
        setError('Продолжительность цикла: целое число дней от 1 до 730.');
        return;
      }
    }

    setCreating(true);
    setError(null);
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
    } catch (createError) {
      setError(errorMessage(createError));
    } finally {
      setCreating(false);
    }
  }

  function confirmDelete(program: Program) {
    void (async () => {
      try {
        const assessment = await assessProgramDeletion(db, program.id);
        if (!assessment.canDelete) {
          Alert.alert(
            'Удаление недоступно',
            `У программы есть значимая история. Используйте архивирование.\n${assessment.reasons.join('\n')}`,
          );
          return;
        }
        Alert.alert('Удалить программу?', `«${program.name}» будет удалена без возможности восстановления.`, [
          { text: 'Отмена', style: 'cancel' },
          {
            text: 'Удалить',
            style: 'destructive',
            onPress: () => {
              void runAction(program.id, async () => {
                await deleteProgramCompletely(db, program.id);
              });
            },
          },
        ]);
      } catch (assessError) {
        setError(errorMessage(assessError));
      }
    })();
  }

  function openReschedule(program: Program) {
    setRescheduleId(program.id);
    setRescheduleInitialDuration(
      program.durationDays !== null
        ? String(program.durationDays)
        : program.cycleLengthWeeks !== null
          ? String(program.cycleLengthWeeks * 7)
          : '30',
    );
  }

  return (
    <View style={styles.block}>
      <Button mode="contained" contentStyle={styles.hit} onPress={() => setDialogOpen(true)}>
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
          Пока нет программ. Создайте программу, добавьте типы тренировок и опубликуйте её.
        </Text>
      ) : null}
      {rows.map((row) => {
        const {
          program,
          publishedVersion,
          hasDraft,
          workoutTypeCount,
          weeklyAssignmentCount,
          upcomingCount,
          weeklyGrid,
          listStatus,
        } = row;
        return (
          <View
            key={program.id}
            style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <View style={styles.titleRow}>
              <View style={[styles.accentBar, { backgroundColor: statusColor(listStatus) }]} />
              <Pressable
                accessibilityRole="button"
                style={styles.titlePress}
                onPress={() => router.push(appHref(`/programs/${program.id}`))}>
                <View style={styles.nameRow}>
                  <View
                    accessibilityLabel={PROGRAM_LIST_STATUS_LABEL[listStatus]}
                    style={[styles.statusDot, { backgroundColor: statusColor(listStatus) }]}
                  />
                  <Text variant="titleMedium" style={{ color: palette.text, flex: 1 }}>
                    {program.name}
                  </Text>
                  {hasDraft ? (
                    <Text
                      accessibilityLabel="Есть неопубликованные изменения"
                      variant="labelLarge"
                      style={{ color: palette.warning, fontWeight: '700' }}>
                      !
                    </Text>
                  ) : null}
                </View>
                <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                  {`${PROGRAM_LIST_STATUS_LABEL[listStatus]}${
                    publishedVersion !== null ? ` · v${publishedVersion}` : ' · нет публикации'
                  }`}
                </Text>
                <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                  {PROGRAM_SCHEDULE_MODE_LABEL[program.scheduleMode]}
                </Text>
              </Pressable>
              <OverflowMenu
                accessibilityLabel={`Действия программы «${program.name}»`}
                items={[
                  {
                    key: 'open',
                    title: 'Открыть',
                    onPress: () => router.push(appHref(`/programs/${program.id}`)),
                  },
                  ...(!program.isArchived && !program.isActive && publishedVersion !== null
                    ? [
                        {
                          key: 'activate',
                          title: 'Активировать',
                          onPress: () => {
                            void runAction(program.id, async () => {
                              await activateProgram(db, program.id);
                            });
                          },
                        },
                      ]
                    : []),
                  ...(program.isActive
                    ? [
                        {
                          key: 'restore-cal',
                          title: 'Дозаполнить открытые циклы',
                          onPress: () => {
                            void runAction(program.id, async () => {
                              await restoreActiveProgramCalendar(db, program.id);
                            });
                          },
                        },
                      ]
                    : []),
                  {
                    key: 'copy',
                    title: 'Создать копию',
                    onPress: () => {
                      void runAction(program.id, async () => {
                        const copy = await duplicateProgram(db, program.id);
                        router.push(appHref(`/programs/${copy.program.id}`));
                      });
                    },
                  },
                  ...(!program.isArchived && publishedVersion !== null
                    ? [
                        {
                          key: 'plan',
                          title: 'Запланировать цикл',
                          onPress: () => openReschedule(program),
                        },
                      ]
                    : []),
                  ...(!program.isArchived && (program.isActive || publishedVersion !== null)
                    ? [
                        {
                          key: 'unpublish',
                          title: 'Снять с публикации',
                          onPress: () => {
                            void runAction(program.id, async () => {
                              await unpublishProgram(db, program.id, { excludeFuture: true });
                            });
                          },
                        },
                      ]
                    : []),
                  ...(!program.isArchived
                    ? [
                        {
                          key: 'archive',
                          title: 'Архивировать',
                          onPress: () => {
                            void runAction(program.id, async () => {
                              await archiveProgram(db, program.id, { excludeFuture: true });
                            });
                          },
                        },
                      ]
                    : [
                        {
                          key: 'restore',
                          title: 'Восстановить из архива',
                          onPress: () => {
                            void runAction(program.id, async () => {
                              await restoreProgramFromArchive(db, program.id);
                            });
                          },
                        },
                      ]),
                  {
                    key: 'delete',
                    title: 'Удалить',
                    destructive: true,
                    onPress: () => confirmDelete(program),
                  },
                ]}
              />
            </View>

            <View style={styles.metrics}>
              <Metric
                value={String(workoutTypeCount)}
                label={workoutTypeCount === 1 ? 'тип тренировки' : 'типов тренировок'}
              />
              <Metric
                value={
                  program.scheduleMode === 'floating'
                    ? String(program.targetWorkoutsPerWeek)
                    : String(weeklyAssignmentCount)
                }
                label={
                  program.scheduleMode === 'floating'
                    ? 'цель в неделю'
                    : weeklyAssignmentCount === 1
                      ? 'тренировка в неделю'
                      : 'тренировок в неделю'
                }
              />
              <Metric
                value={program.durationDays !== null ? String(program.durationDays) : '—'}
                label="дней в цикле"
              />
            </View>

            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {`Предстоящих тренировок: ${upcomingCount}`}
            </Text>

            {program.scheduleMode === 'fixed_weekly' && weeklyGrid.length > 0 ? (
              <View
                accessibilityLabel="Тренировочные дни недели"
                style={styles.weekStrip}>
                {weeklyGrid.map((cell) => {
                  const hasWorkout = cell.templateNames.length > 0;
                  return (
                    <View key={cell.weekday} style={styles.weekDayCell}>
                      <Text
                        variant="labelSmall"
                        style={{
                          color: hasWorkout ? palette.text : palette.textMuted,
                          textAlign: 'center',
                        }}>
                        {cell.shortLabel.toLocaleLowerCase('ru-RU')}
                      </Text>
                      <View
                        style={[
                          styles.weekDayDot,
                          {
                            backgroundColor: hasWorkout ? palette.primary : palette.border,
                            opacity: hasWorkout ? 1 : 0.45,
                          },
                        ]}
                      />
                    </View>
                  );
                })}
              </View>
            ) : null}

            <Button
              mode="text"
              compact
              icon={expandedProgramIds.has(program.id) ? 'chevron-up' : 'chevron-down'}
              contentStyle={styles.hit}
              onPress={() => toggleProgramExpanded(program.id)}>
              {expandedProgramIds.has(program.id) ? 'Скрыть циклы' : 'Показать циклы'}
            </Button>

            {expandedProgramIds.has(program.id) ? (
              <PlanningCycleList
                programId={program.id}
                reloadToken={cycleReloadToken}
                onPlanCycle={
                  publishedVersion !== null ? () => openReschedule(program) : undefined
                }
                onChanged={() => {
                  bumpCycleLists();
                  void load();
                }}
              />
            ) : null}
            {busyId === program.id ? (
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                Выполняется…
              </Text>
            ) : null}
          </View>
        );
      })}

      {error ? (
        <Text variant="bodyMedium" style={{ color: palette.error }}>
          {error}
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
                  { value: 'fixed_weekly', label: 'Фиксированный' },
                  { value: 'floating', label: 'Плавающий' },
                ]}
              />
              <FormField
                label={mode === 'floating' ? 'Цель: тренировок в неделю' : 'Тренировок в неделю (цель)'}
                value={perWeek}
                onChangeText={(value) => setPerWeek(value.replace(/\D/g, ''))}
                keyboardType="numeric"
              />
              <DateInput label="Дата старта (необязательно)" value={startDate} onChange={setStartDate} />
              <FormField
                label="Продолжительность цикла, дней"
                value={durationDays}
                onChangeText={(value) => setDurationDays(value.replace(/\D/g, ''))}
                keyboardType="numeric"
                helperText="Календарные дни, включая отдых."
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

        <CyclePlanDialog
          visible={rescheduleId !== null}
          programId={rescheduleId}
          initialDurationDays={rescheduleInitialDuration}
          onDismiss={() => setRescheduleId(null)}
          onApplied={() => {
            if (rescheduleId) {
              setExpandedProgramIds((current) => new Set(current).add(rescheduleId));
            }
            bumpCycleLists();
            void load();
          }}
        />
      </Portal>
    </View>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  const { palette } = useResolvedTheme();
  return (
    <View style={styles.metric}>
      <Text variant="titleSmall" style={{ color: palette.text }}>
        {value}
      </Text>
      <Text variant="labelSmall" style={{ color: palette.textMuted }}>
        {label}
      </Text>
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
    gap: 10,
    padding: 12,
  },
  titleRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
  },
  accentBar: {
    borderRadius: 2,
    marginTop: 4,
    minHeight: 48,
    width: 4,
  },
  titlePress: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  statusDot: {
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metric: {
    minWidth: 88,
  },
  weekStrip: {
    flexDirection: 'row',
    gap: 4,
  },
  weekDayCell: {
    alignItems: 'center',
    flex: 1,
    gap: 4,
  },
  weekDayDot: {
    alignSelf: 'stretch',
    borderRadius: 4,
    height: 10,
  },
  hit: {
    minHeight: 48,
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
