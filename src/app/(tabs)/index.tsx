import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button, IconButton, Text } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActivityMetric } from '@/components/activity-metric';
import { FloatingScheduleDialog } from '@/components/schedule-dialogs';
import { SectionCard } from '@/components/section-card';
import { useScheduleActions } from '@/components/schedule-action-host';
import { TodayWorkoutCard } from '@/components/today-workout-card';
import { getLatestWeightKg } from '@/database/repositories/measurements-repository';
import { findOpenWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import type { WorkoutSession } from '@/domain/workout/schemas';
import { WORKOUT_SESSION_STATUS_LABEL } from '@/domain/workout/constants';
import { promptCompleteWorkoutSession } from '@/features/workout/complete-session-prompt';
import { pauseWorkoutSession, resumeWorkoutSession } from '@/features/workout/pause-resume-session';
import { reopenWorkoutSession } from '@/features/workout/reopen-session';
import { loadTodayDashboard, type TodayDashboard } from '@/features/today/load-today';
import {
  buildTodayWorkoutEntries,
  partitionTodayWorkoutEntries,
  type TodayWorkoutEntry,
} from '@/features/today/today-workout-entries';
import { WeekActivityCard } from '@/components/today/week-activity-card';
import {
  buildWeekActivitySummary,
  type WeekActivitySummary,
} from '@/features/today/week-activity-summary';
import {
  buildWeekScheduleWarnings,
  type WeekScheduleWarning,
} from '@/features/today/week-schedule-warnings';
import { runScheduleMaintenance } from '@/features/schedule/maintain-schedule';
import { weekdayOfLocalDate, weekdayShortLabel } from '@/features/schedule/local-dates';
import {
  countWorkoutsOnDate,
  peekFloatingQueue,
  scheduleFloatingWorkout,
  type FloatingQueuePreview,
} from '@/features/schedule/schedule-floating';
import { primaryScheduleMark } from '@/features/schedule/status-mark';
import { openOrStartScheduledWorkout } from '@/features/workout/open-or-start-scheduled';
import { startFreeSession } from '@/features/workout/start-free-session';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useAppStore } from '@/stores/app-store';
import { useCalendarUiStore } from '@/stores/calendar-ui-store';
import { formatDisplayDateWithWeekday } from '@/utils/display-date';
import { toLocalDateString } from '@/utils/datetime';
import { errorMessage } from '@/utils/error-message';
import { formatWeightKg } from '@/utils/number-input';
import { appHref } from '@/utils/route-params';

function openCalendar(input?: {
  selectedDate?: string | null;
  programId?: string | null;
  planningCycleId?: string | null;
}) {
  useCalendarUiStore.getState().openWithFilter({
    selectedDate: input?.selectedDate ?? toLocalDateString(),
    programId: input?.programId ?? null,
    planningCycleId: input?.planningCycleId ?? null,
  });
  router.push('/calendar');
}

export default function TodayScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { palette, isDark } = useResolvedTheme();
  const weekStartsOn = useAppStore((state) => state.settings.weekStartsOn);
  const profile = useAppStore((state) => state.profile);
  const [latestWeightKg, setLatestWeightKg] = useState<number | null>(null);
  const [dashboard, setDashboard] = useState<TodayDashboard | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [queue, setQueue] = useState<FloatingQueuePreview | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [conflictCount, setConflictCount] = useState(0);
  const [openSession, setOpenSession] = useState<WorkoutSession | null>(null);
  const [todayEntries, setTodayEntries] = useState<TodayWorkoutEntry[]>([]);
  const [weekActivity, setWeekActivity] = useState<WeekActivitySummary | null>(null);
  const [weekWarnings, setWeekWarnings] = useState<WeekScheduleWarning[]>([]);
  const [startBusy, setStartBusy] = useState(false);
  const [completedExpanded, setCompletedExpanded] = useState(false);

  const refresh = useCallback(async () => {
    const today = toLocalDateString();
    let warning: string | null = null;
    try {
      await runScheduleMaintenance(db);
    } catch (error) {
      warning = errorMessage(error);
    }
    try {
      const [data, weight, floatingQueue, open, activity, scheduleWarnings] =
        await Promise.all([
          loadTodayDashboard(db, { today, weekStartsOn }),
          getLatestWeightKg(db),
          peekFloatingQueue(db),
          findOpenWorkoutSession(db),
          buildWeekActivitySummary(db, {
            today,
            weekStartsOn,
            personalGoal: profile?.workoutsPerWeek ?? null,
          }),
          buildWeekScheduleWarnings(db, { today }),
        ]);
      const entries = await buildTodayWorkoutEntries(db, {
        today,
        todayViews: data.todayWorkouts,
      });
      setDashboard(data);
      setLatestWeightKg(weight);
      setQueue(floatingQueue);
      setOpenSession(open);
      setTodayEntries(entries);
      setWeekActivity(activity);
      setWeekWarnings(scheduleWarnings);
      setMessage(warning);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }, [db, profile, weekStartsOn]);

  const goToSession = useCallback((sessionId: string) => {
    router.push(appHref(`/workout/${sessionId}`));
  }, []);

  const confirmReopen = useCallback(
    (session: WorkoutSession) => {
      Alert.alert(
        'Возобновить тренировку?',
        'Все ранее записанные результаты будут сохранены.',
        [
          { text: 'Отмена', style: 'cancel' },
          {
            text: 'Возобновить',
            onPress: () => {
              void (async () => {
                setStartBusy(true);
                try {
                  const result = await reopenWorkoutSession(db, session.id);
                  if (result.kind === 'blocked_other_open') {
                    Alert.alert(
                      'Сейчас выполняется другая тренировка',
                      `«${result.openSession.title}» (${WORKOUT_SESSION_STATUS_LABEL[result.openSession.status]}). Сначала продолжите или завершите её.`,
                      [
                        { text: 'Отмена', style: 'cancel' },
                        {
                          text: 'К текущей',
                          onPress: () => goToSession(result.openSession.id),
                        },
                      ],
                    );
                    return;
                  }
                  goToSession(result.session.id);
                  await refresh();
                } catch (error) {
                  setMessage(errorMessage(error));
                } finally {
                  setStartBusy(false);
                }
              })();
            },
          },
        ],
      );
    },
    [db, goToSession, refresh],
  );

  const startScheduled = useCallback(
    async (scheduledWorkoutId: string, confirmEarlyStart = false) => {
      setStartBusy(true);
      setMessage(null);
      try {
        const result = await openOrStartScheduledWorkout(db, scheduledWorkoutId, {
          confirmEarlyStart,
        });
        if (result.blockedOpenSession) {
          Alert.alert(
            'Сейчас выполняется другая тренировка',
            `«${result.blockedOpenSession.title}» (${WORKOUT_SESSION_STATUS_LABEL[result.blockedOpenSession.status]}). Её нужно продолжить или завершить — иначе плановая не начнётся.`,
            [
              { text: 'Отмена', style: 'cancel' },
              {
                text: 'К текущей',
                onPress: () => goToSession(result.blockedOpenSession!.id),
              },
            ],
          );
          return;
        }
        goToSession(result.session.id);
        await refresh();
      } catch (error) {
        const text = errorMessage(error);
        if (text.includes('Подтвердите ранний старт') && !confirmEarlyStart) {
          Alert.alert('Ранний старт', text, [
            { text: 'Отмена', style: 'cancel' },
            {
              text: 'Начать сейчас',
              onPress: () => {
                void openOrStartScheduledWorkout(db, scheduledWorkoutId, {
                  confirmEarlyStart: true,
                })
                  .then((early) => {
                    if (early.blockedOpenSession) {
                      Alert.alert(
                        'Сейчас выполняется другая тренировка',
                        `«${early.blockedOpenSession.title}». Сначала продолжите или завершите её.`,
                        [
                          { text: 'Отмена', style: 'cancel' },
                          {
                            text: 'К текущей',
                            onPress: () => goToSession(early.blockedOpenSession!.id),
                          },
                        ],
                      );
                      return;
                    }
                    goToSession(early.session.id);
                    return refresh();
                  })
                  .catch((earlyError: unknown) => setMessage(errorMessage(earlyError)));
              },
            },
          ]);
          return;
        }
        setMessage(text);
      } finally {
        setStartBusy(false);
      }
    },
    [db, goToSession, refresh],
  );

  const handleStartFree = useCallback(async () => {
    setStartBusy(true);
    setMessage(null);
    try {
      const result = await startFreeSession(db);
      if (result.kind === 'blocked_other_open') {
        Alert.alert(
          'Сейчас выполняется другая тренировка',
          `«${result.openSession.title}». Сначала продолжите или завершите её.`,
          [
            { text: 'Отмена', style: 'cancel' },
            { text: 'К текущей', onPress: () => goToSession(result.openSession.id) },
          ],
        );
        return;
      }
      goToSession(result.session.id);
      await refresh();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setStartBusy(false);
    }
  }, [db, goToSession, refresh]);

  const handlePause = useCallback(
    (sessionId: string) => {
      void (async () => {
        setStartBusy(true);
        try {
          await pauseWorkoutSession(db, sessionId);
          await refresh();
        } catch (error) {
          setMessage(errorMessage(error));
        } finally {
          setStartBusy(false);
        }
      })();
    },
    [db, refresh],
  );

  const handleResumeExecution = useCallback(
    (sessionId: string) => {
      void (async () => {
        setStartBusy(true);
        try {
          await resumeWorkoutSession(db, sessionId);
          goToSession(sessionId);
          await refresh();
        } catch (error) {
          setMessage(errorMessage(error));
        } finally {
          setStartBusy(false);
        }
      })();
    },
    [db, goToSession, refresh],
  );

  const handleComplete = useCallback(
    (sessionId: string) => {
      void promptCompleteWorkoutSession(db, {
        sessionId,
        onAfterComplete: async () => {
          await refresh();
        },
        onDiscard: async () => {
          await refresh();
        },
        onAddExercise: () => {
          goToSession(sessionId);
        },
      });
    },
    [db, goToSession, refresh],
  );

  const actions = useScheduleActions(() => {
    void refresh();
  });

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refresh();
      }
    });
    return () => subscription.remove();
  }, [refresh]);

  const { main: mainEntries, closed: closedEntries } = useMemo(
    () => partitionTodayWorkoutEntries(todayEntries),
    [todayEntries],
  );

  const realWeightKg = latestWeightKg ?? profile?.currentWeightKg ?? null;
  const realWeightLabel = realWeightKg !== null ? formatWeightKg(realWeightKg) : null;

  const visibleWeekWarnings = useMemo(() => {
    // Текущую «пустую» неделю уже показывает WeekActivityCard — не дублируем.
    return weekWarnings.filter(
      (item) => item.kind !== 'current_empty' && item.kind !== 'current_all_cancelled',
    );
  }, [weekWarnings]);

  const cardHandlers = {
    onStartScheduled: (scheduledWorkoutId: string) => {
      void startScheduled(scheduledWorkoutId);
    },
    onOpenSession: goToSession,
    onReopenSession: confirmReopen,
    onPauseSession: handlePause,
    onResumeExecution: handleResumeExecution,
    onCompleteSession: handleComplete,
  };

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 6, paddingBottom: 16 }]}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text variant="headlineSmall" style={{ color: palette.text }}>
              FitMind AI
            </Text>
            {profile?.displayName ? (
              <Text variant="titleMedium" style={{ color: palette.text }}>
                {`Привет, ${profile.displayName}!`}
              </Text>
            ) : null}
            <Text
              variant="bodyMedium"
              style={{ color: palette.textMuted }}
              onPress={() => openCalendar({ selectedDate: dashboard?.today ?? null })}>
              {dashboard ? formatDisplayDateWithWeekday(dashboard.today) : ''}
            </Text>
          </View>
          <IconButton
            accessibilityLabel="Настройки"
            icon="cog-outline"
            iconColor={palette.text}
            mode="contained"
            onPress={() => router.push('/settings')}
            size={22}
            style={[styles.settingsButton, { backgroundColor: palette.card }]}
          />
        </View>

        {message ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {message}
          </Text>
        ) : null}

        {!dashboard ? (
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            Загрузка плана…
          </Text>
        ) : null}

        {realWeightLabel ? (
          <View style={[styles.statsRow, { borderColor: palette.border }]}>
            <ActivityMetric label="Вес" value={`${realWeightLabel} кг`} />
          </View>
        ) : null}

        {weekActivity ? (
          <WeekActivityCard
            summary={weekActivity}
            onGoToPlanning={() => {
              if (dashboard?.activeProgram?.scheduleMode === 'floating') {
                openCalendar({ selectedDate: dashboard.today });
                return;
              }
              router.push('/program');
            }}
          />
        ) : null}

        {visibleWeekWarnings.map((item) => (
          <Pressable
            key={`${item.kind}:${item.weekStart}`}
            onPress={() => {
              if (item.actionTarget === 'program') {
                router.push('/program');
                return;
              }
              openCalendar({ selectedDate: item.weekStart });
            }}
            style={[
              styles.warningCard,
              { backgroundColor: palette.card, borderColor: palette.warning },
            ]}>
            <MaterialCommunityIcons
              name="calendar-alert"
              size={22}
              color={palette.warning}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="titleSmall" style={{ color: palette.text }}>
                {item.title}
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                {item.detail}
              </Text>
              <Text variant="labelLarge" style={{ color: palette.primary }}>
                {item.actionLabel}
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={palette.textMuted} />
          </Pressable>
        ))}

        {dashboard &&
        !dashboard.activeProgram &&
        dashboard.todayWorkouts.length === 0 &&
        todayEntries.length === 0 &&
        weekWarnings.every((item) => item.kind !== 'no_active_program') ? (
          <SectionCard title="Нет активной программы">
            <Text variant="bodyMedium" style={{ color: palette.text }}>
              Создайте программу, добавьте типы тренировок и опубликуйте её. Затем сделайте программу
              активной или запланируйте тренировочный цикл.
            </Text>
            <Button mode="contained" onPress={() => router.push('/program')}>
              Перейти в План
            </Button>
          </SectionCard>
        ) : null}

        {dashboard?.missedCount ? (
          <SectionCard title="Пропуски" accentColor={palette.warning}>
            <Text variant="bodyMedium" style={{ color: palette.text }}>
              {`Пропущено на этой неделе: ${dashboard.missedCount}.`}
            </Text>
          </SectionCard>
        ) : null}

        {dashboard &&
        dashboard.todayWorkouts.length === 0 &&
        (dashboard.activeProgram || dashboard.nearest) ? (
          <SectionCard title="Сегодня отдых">
            <Text variant="bodyMedium" style={{ color: palette.text }}>
              На сегодня тренировка не запланирована.
            </Text>
            {dashboard.nearest ? (
              <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                {`Ближайшая: ${dashboard.nearest.programName} — ${dashboard.nearest.templateName}, ${formatDisplayDateWithWeekday(dashboard.nearest.workout.localDate)}.`}
              </Text>
            ) : (
              <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                {dashboard.activeProgram?.scheduleMode === 'floating'
                  ? 'Плавающий график: назначьте следующую тренировку вручную.'
                  : 'В ближайшем горизонте плана тренировок нет. Проверьте дни недели в программе.'}
              </Text>
            )}
            <Button
              mode="outlined"
              onPress={() =>
                openCalendar({
                  selectedDate: dashboard.nearest?.workout.localDate ?? dashboard.today,
                  programId: dashboard.nearest?.workout.programId ?? null,
                  planningCycleId: dashboard.nearest?.workout.planningCycleId ?? null,
                })
              }>
              {dashboard.nearest ? 'Открыть в календаре' : 'Открыть календарь'}
            </Button>
            {dashboard.activeProgram?.scheduleMode === 'floating' ? (
              <Button
                mode="contained"
                onPress={() => {
                  setScheduleError(null);
                  void countWorkoutsOnDate(db, dashboard.today, dashboard.activeProgram?.id).then(
                    setConflictCount,
                  );
                  setScheduleOpen(true);
                }}>
                Запланировать тренировку
              </Button>
            ) : null}
          </SectionCard>
        ) : null}

        {mainEntries.length === 0 && closedEntries.length > 0 ? (
          <View
            style={[
              styles.emptyClosed,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}>
            <Text variant="titleMedium" style={{ color: palette.text }}>
              На сегодня нет незавершённых тренировок
            </Text>
            <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
              Можно начать свободную тренировку или открыть список закрытых.
            </Text>
            {!completedExpanded ? (
              <Button mode="outlined" onPress={() => setCompletedExpanded(true)}>
                Показать закрытые
              </Button>
            ) : null}
          </View>
        ) : null}

        {mainEntries.map((entry) => (
          <TodayWorkoutCard
            key={entry.key}
            entry={entry}
            actions={actions}
            handlers={cardHandlers}
            hasOpenSession={Boolean(openSession)}
            openSessionId={openSession?.id ?? null}
            startBusy={startBusy}
          />
        ))}

        {closedEntries.length > 0 ? (
          <View style={styles.completedBlock}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: completedExpanded }}
              onPress={() => setCompletedExpanded((value) => !value)}
              style={styles.completedHeader}>
              <Text variant="titleSmall" style={{ color: palette.text, flex: 1 }}>
                {`Завершённые и закрытые · ${closedEntries.length}`}
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                {completedExpanded ? 'свернуть' : 'показать'}
              </Text>
            </Pressable>
            {completedExpanded
              ? closedEntries.map((entry) => (
                  <TodayWorkoutCard
                    key={entry.key}
                    entry={entry}
                    actions={actions}
                    handlers={cardHandlers}
                    hasOpenSession={Boolean(openSession)}
                    openSessionId={openSession?.id ?? null}
                    startBusy={startBusy}
                  />
                ))
              : null}
          </View>
        ) : null}

        <Button
          mode="outlined"
          icon="plus"
          disabled={startBusy || Boolean(openSession)}
          onPress={() => void handleStartFree()}>
          {openSession ? 'Свободная · есть открытая' : 'Свободная тренировка'}
        </Button>

        {dashboard ? (
          <SectionCard title="Неделя">
            <Button
              compact
              mode="text"
              onPress={() => openCalendar({ selectedDate: dashboard.today })}>
              Открыть календарь
            </Button>
            <View style={styles.weekRow}>
              {dashboard.weekDates.map((date) => {
                const dayWorkouts = dashboard.weekWorkouts.filter(
                  (view) => view.workout.localDate === date,
                );
                const mark = primaryScheduleMark(dayWorkouts.map((item) => item.workout));
                const label = mark?.shortLabel ?? 'Нет';
                const color = mark?.color ?? palette.textMuted;
                const isToday = date === dashboard.today;
                return (
                  <View
                    key={date}
                    accessibilityLabel={`${weekdayShortLabel(weekdayOfLocalDate(date))}, ${label}`}
                    style={[
                      styles.weekDay,
                      isToday ? { backgroundColor: isDark ? '#243044' : '#DBEAFE' } : null,
                    ]}>
                    <Text variant="labelSmall" style={{ color: palette.textMuted }}>
                      {weekdayShortLabel(weekdayOfLocalDate(date))}
                    </Text>
                    <Text variant="titleSmall" style={{ color: palette.text }}>
                      {Number(date.slice(8))}
                    </Text>
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: mark ? color : 'transparent', borderColor: color },
                      ]}
                    />
                    <Text variant="labelSmall" style={{ color, fontSize: 10 }}>
                      {label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </SectionCard>
        ) : null}
      </ScrollView>
      <FloatingScheduleDialog
        visible={scheduleOpen}
        busy={scheduleBusy}
        error={scheduleError}
        templateName={queue?.templateName ?? null}
        conflictCount={conflictCount}
        onDismiss={() => setScheduleOpen(false)}
        onPreviewDate={(localDate) => {
          void countWorkoutsOnDate(db, localDate, dashboard?.activeProgram?.id).then(
            setConflictCount,
          );
        }}
        onConfirm={(input) => {
          setScheduleBusy(true);
          setScheduleError(null);
          void scheduleFloatingWorkout(db, input)
            .then(async () => {
              setScheduleOpen(false);
              await refresh();
            })
            .catch((error: unknown) => {
              setScheduleError(errorMessage(error));
            })
            .finally(() => {
              setScheduleBusy(false);
            });
        }}
      />
      {actions.dialogs}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    gap: 8,
    paddingHorizontal: 16,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  settingsButton: {
    height: 44,
    margin: 0,
    width: 44,
  },
  statsRow: {
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 8,
  },
  emptyClosed: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  completedBlock: {
    gap: 8,
  },
  completedHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    minHeight: 48,
    paddingVertical: 4,
  },
  weekRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 4,
  },
  weekDay: {
    alignItems: 'center',
    borderRadius: 8,
    flex: 1,
    gap: 2,
    paddingVertical: 4,
  },
  statusDot: {
    borderRadius: 4,
    borderWidth: 1,
    height: 8,
    width: 8,
  },
  warningCard: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    padding: 12,
  },
});
