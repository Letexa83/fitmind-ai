import { useCallback, useEffect, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button, IconButton, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActivityMetric } from '@/components/activity-metric';
import { FloatingScheduleDialog } from '@/components/schedule-dialogs';
import { SectionCard } from '@/components/section-card';
import { useScheduleActions } from '@/components/schedule-action-host';
import { ScheduledWorkoutCard } from '@/components/scheduled-workout-card';
import { getLatestWeightKg } from '@/database/repositories/measurements-repository';
import { demoCoach } from '@/features/today/demo-today';
import { loadTodayDashboard, type TodayDashboard } from '@/features/today/load-today';
import { runScheduleMaintenance } from '@/features/schedule/maintain-schedule';
import { weekdayOfLocalDate, weekdayShortLabel } from '@/features/schedule/local-dates';
import {
  countWorkoutsOnDate,
  peekFloatingQueue,
  scheduleFloatingWorkout,
  type FloatingQueuePreview,
} from '@/features/schedule/schedule-floating';
import { primaryScheduleMark } from '@/features/schedule/status-mark';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useAppStore } from '@/stores/app-store';
import { useCalendarUiStore } from '@/stores/calendar-ui-store';
import { formatDisplayDateWithWeekday } from '@/utils/display-date';
import { toLocalDateString } from '@/utils/datetime';
import { errorMessage } from '@/utils/error-message';
import { formatWeightKg } from '@/utils/number-input';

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

  const refresh = useCallback(async () => {
    const today = toLocalDateString();
    let warning: string | null = null;
    try {
      await runScheduleMaintenance(db);
    } catch (error) {
      warning = errorMessage(error);
    }
    try {
      const [data, weight, floatingQueue] = await Promise.all([
        loadTodayDashboard(db, { today, weekStartsOn }),
        getLatestWeightKg(db),
        peekFloatingQueue(db),
      ]);
      setDashboard(data);
      setLatestWeightKg(weight);
      setQueue(floatingQueue);
      setMessage(warning);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }, [db, weekStartsOn]);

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

  const realWeightKg = latestWeightKg ?? profile?.currentWeightKg ?? null;
  const realWeightLabel = realWeightKg !== null ? formatWeightKg(realWeightKg) : null;
  const plannedToday =
    dashboard?.todayWorkouts.filter((view) => view.workout.status === 'PLANNED') ?? [];
  const visibleToday = dashboard?.todayWorkouts ?? [];

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: 16 }]}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text variant="headlineSmall" style={{ color: palette.text }}>
              FitMind AI
            </Text>
            <Text
              variant="bodyMedium"
              style={{ color: palette.textMuted }}
              onPress={() => openCalendar({ selectedDate: dashboard?.today ?? null })}>
              {dashboard ? formatDisplayDateWithWeekday(dashboard.today) : ''}
            </Text>
            {realWeightLabel ? (
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                {`Вес ${realWeightLabel} кг`}
              </Text>
            ) : null}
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

        {dashboard && !dashboard.activeProgram && visibleToday.length === 0 ? (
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
              {`Пропущено на этой неделе: ${dashboard.missedCount}. Это отметка календаря.`}
            </Text>
          </SectionCard>
        ) : null}

        {dashboard && visibleToday.length === 0 && (dashboard.activeProgram || dashboard.nearest) ? (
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

        {visibleToday.map((view) => (
          <ScheduledWorkoutCard
            key={view.workout.id}
            view={view}
            actions={actions}
            showOriginalDate
          />
        ))}

        {plannedToday.length > 0 ? (
          <View style={styles.startBlock}>
            <Button mode="contained" disabled style={styles.startButton}>
              Начать тренировку
            </Button>
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              На следующем этапе
            </Text>
          </View>
        ) : null}

        {realWeightLabel ? (
          <SectionCard title="Последний вес">
            <Text variant="headlineSmall" style={{ color: palette.text }}>
              {`${realWeightLabel} кг`}
            </Text>
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              Из журнала измерений на этом телефоне.
            </Text>
          </SectionCard>
        ) : null}

        {dashboard ? (
          <SectionCard title="Неделя в календаре">
            <Button compact mode="text" onPress={() => openCalendar({ selectedDate: dashboard.today })}>
              Открыть календарь
            </Button>
            <View style={styles.metricsGrid}>
              <ActivityMetric label="План" value={String(dashboard.weekCounts.planned)} />
              <ActivityMetric label="Отменено" value={String(dashboard.weekCounts.cancelled)} />
              <ActivityMetric label="Пропущено" value={String(dashboard.weekCounts.missed)} />
              <ActivityMetric label="Перенесено" value={String(dashboard.weekCounts.rescheduled)} />
            </View>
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

        <SectionCard accentColor={palette.ai} showDemoBadge title="ИИ-тренер">
          <Text variant="bodyMedium" style={{ color: palette.text }}>
            {demoCoach.hasNewRecommendation ? 'Есть новая рекомендация' : 'Новых рекомендаций нет'}
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            {demoCoach.summary}
          </Text>
        </SectionCard>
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
    gap: 12,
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
  startBlock: {
    gap: 4,
  },
  startButton: {
    borderRadius: 12,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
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
});
