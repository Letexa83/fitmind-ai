import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { Button, IconButton, Menu, SegmentedButtons, Text } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { FloatingScheduleDialog } from '@/components/schedule-dialogs';
import { ScheduledWorkoutCard } from '@/components/scheduled-workout-card';
import { useScheduleActions } from '@/components/schedule-action-host';
import { listPlanningCyclesByProgram } from '@/database/repositories/planning-cycles-repository';
import { getActiveProgram, listPrograms } from '@/database/repositories/programs-repository';
import type { PlanningCycle } from '@/domain/planning/schemas';
import type { Program } from '@/domain/programs/schemas';
import { runScheduleMaintenance } from '@/features/schedule/maintain-schedule';
import {
  addLocalDays,
  addLocalMonths,
  listMonthGridLocalDates,
  listWeekLocalDates,
  localDateToDate,
  sameLocalMonth,
  startOfMonth,
  weekdayOfLocalDate,
  weekdayShortLabel,
} from '@/features/schedule/local-dates';
import {
  loadScheduledWorkoutViews,
  type ScheduledWorkoutView,
} from '@/features/schedule/load-workout-views';
import {
  countWorkoutsOnDate,
  peekFloatingQueue,
  scheduleFloatingWorkout,
  type FloatingQueuePreview,
} from '@/features/schedule/schedule-floating';
import { primaryScheduleMark } from '@/features/schedule/status-mark';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useAppStore } from '@/stores/app-store';
import { formatCyclePeriodShort } from '@/features/planning/cycle-label';
import { useCalendarUiStore } from '@/stores/calendar-ui-store';
import { errorMessage } from '@/utils/error-message';
import { formatDisplayDateWithWeekday } from '@/utils/display-date';
import { toLocalDateString } from '@/utils/datetime';

type CalendarMode = 'week' | 'month';

type PlanCalendarPanelProps = {
  showExcluded?: boolean;
};

export function PlanCalendarPanel({ showExcluded = false }: PlanCalendarPanelProps) {
  const db = useSQLiteContext();
  const { palette, isDark } = useResolvedTheme();
  const weekStartsOn = useAppStore((state) => state.settings.weekStartsOn);
  const filter = useCalendarUiStore((state) => state.filter);
  const setFilter = useCalendarUiStore((state) => state.setFilter);
  const clearFilter = useCalendarUiStore((state) => state.clearFilter);

  const [mode, setMode] = useState<CalendarMode>('week');
  const [anchor, setAnchor] = useState(() => toLocalDateString());
  const [selected, setSelected] = useState(() => toLocalDateString());
  const [activeProgram, setActiveProgram] = useState<Program | null>(null);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [cycles, setCycles] = useState<PlanningCycle[]>([]);
  const [workouts, setWorkouts] = useState<ScheduledWorkoutView[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [queue, setQueue] = useState<FloatingQueuePreview | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [conflictCount, setConflictCount] = useState(0);
  const [programMenuOpen, setProgramMenuOpen] = useState(false);
  const [cycleMenuOpen, setCycleMenuOpen] = useState(false);

  const refresh = useCallback(async () => {
    let warning: string | null = null;
    try {
      await runScheduleMaintenance(db);
    } catch (error) {
      warning = errorMessage(error);
    }
    try {
      const currentFilter = useCalendarUiStore.getState().filter;
      const [active, allPrograms] = await Promise.all([
        getActiveProgram(db),
        listPrograms(db, { includeArchived: false }),
      ]);
      setActiveProgram(active);
      setPrograms(allPrograms);
      setQueue(active?.scheduleMode === 'floating' ? await peekFloatingQueue(db) : null);

      if (currentFilter.programId) {
        setCycles(await listPlanningCyclesByProgram(db, currentFilter.programId));
      } else {
        setCycles([]);
      }

      const range =
        mode === 'week'
          ? listWeekLocalDates(anchor, weekStartsOn)
          : listMonthGridLocalDates(anchor, weekStartsOn);
      const start = range[0];
      const end = range[range.length - 1];
      if (!start || !end) {
        setMessage(warning);
        return;
      }
      setWorkouts(
        await loadScheduledWorkoutViews(db, {
          queryMode: showExcluded ? 'ALL' : 'WORKING',
          fromLocalDate: start,
          toLocalDate: end,
          programId: currentFilter.programId ?? undefined,
          planningCycleId: currentFilter.planningCycleId ?? undefined,
        }),
      );
      setMessage(warning);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }, [anchor, db, mode, showExcluded, weekStartsOn]);

  const actions = useScheduleActions(() => {
    void refresh();
  });

  useFocusEffect(
    useCallback(() => {
      const pendingDate = useCalendarUiStore.getState().filter.selectedDate;
      if (pendingDate) {
        setSelected(pendingDate);
        setAnchor(pendingDate);
        useCalendarUiStore.getState().setFilter({ selectedDate: null });
      }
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

  const dates =
    mode === 'week'
      ? listWeekLocalDates(anchor, weekStartsOn)
      : listMonthGridLocalDates(anchor, weekStartsOn);
  const selectedWorkouts = workouts.filter((view) => view.workout.localDate === selected);
  const today = toLocalDateString();
  const monthLabel = localDateToDate(startOfMonth(anchor)).toLocaleDateString('ru-RU', {
    month: 'long',
    year: 'numeric',
  });
  const weekLabel = `${formatDisplayDateWithWeekday(dates[0] ?? anchor).split(',')[0] ?? ''} – ${
    formatDisplayDateWithWeekday(dates[dates.length - 1] ?? anchor).split(',')[0] ?? ''
  }`;

  const filterProgram = programs.find((program) => program.id === filter.programId) ?? null;
  const filterCycle = cycles.find((cycle) => cycle.id === filter.planningCycleId) ?? null;
  const filterLabel = filter.planningCycleId
    ? `${filterProgram?.name ?? 'Программа'} · ${
        filterCycle
          ? formatCyclePeriodShort(filterCycle)
          : 'цикл'
      }`
    : filter.programId
      ? (filterProgram?.name ?? 'Программа')
      : 'Все программы';

  async function openFloatingSchedule() {
    setScheduleError(null);
    const preview = await peekFloatingQueue(db);
    setQueue(preview);
    setConflictCount(await countWorkoutsOnDate(db, selected, activeProgram?.id));
    setScheduleOpen(true);
  }

  async function confirmFloatingSchedule(input: {
    localDate: string;
    advanceSequence: boolean;
  }) {
    setScheduleBusy(true);
    setScheduleError(null);
    try {
      await scheduleFloatingWorkout(db, input);
      setScheduleOpen(false);
      setSelected(input.localDate);
      setAnchor(input.localDate);
      await refresh();
    } catch (error) {
      setScheduleError(errorMessage(error));
    } finally {
      setScheduleBusy(false);
    }
  }

  return (
    <View style={styles.block}>
      <View style={styles.filterRow}>
        <Menu
          visible={programMenuOpen}
          onDismiss={() => setProgramMenuOpen(false)}
          anchor={
            <Button compact mode="outlined" onPress={() => setProgramMenuOpen(true)}>
              {filterLabel}
            </Button>
          }>
          <Menu.Item
            onPress={() => {
              clearFilter();
              setProgramMenuOpen(false);
              void refresh();
            }}
            title="Все программы"
          />
          {programs.map((program) => (
            <Menu.Item
              key={program.id}
              onPress={() => {
                setFilter({ programId: program.id, planningCycleId: null });
                setProgramMenuOpen(false);
                void refresh();
              }}
              title={program.name}
            />
          ))}
        </Menu>
        {filter.programId ? (
          <Menu
            visible={cycleMenuOpen}
            onDismiss={() => setCycleMenuOpen(false)}
            anchor={
              <Button compact mode="outlined" onPress={() => setCycleMenuOpen(true)}>
                {filter.planningCycleId && filterCycle
                  ? formatCyclePeriodShort(filterCycle)
                  : 'Циклы'}
              </Button>
            }>
            <Menu.Item
              onPress={() => {
                setFilter({ planningCycleId: null });
                setCycleMenuOpen(false);
                void refresh();
              }}
              title="Все циклы"
            />
            {cycles.map((cycle) => (
              <Menu.Item
                key={cycle.id}
                onPress={() => {
                  setFilter({ planningCycleId: cycle.id });
                  setCycleMenuOpen(false);
                  void refresh();
                }}
                title={formatCyclePeriodShort(cycle)}
              />
            ))}
          </Menu>
        ) : null}
        {filter.programId || filter.planningCycleId ? (
          <IconButton
            accessibilityLabel="Сбросить фильтр"
            icon="filter-off-outline"
            iconColor={palette.textMuted}
            size={20}
            onPress={() => {
              clearFilter();
              void refresh();
            }}
          />
        ) : null}
      </View>

      <SegmentedButtons
        value={mode}
        onValueChange={(value) => setMode(value as CalendarMode)}
        buttons={[
          { value: 'week', label: 'Неделя' },
          { value: 'month', label: 'Месяц' },
        ]}
      />
      <View style={styles.nav}>
        <IconButton
          accessibilityLabel="Назад"
          icon="chevron-left"
          iconColor={palette.text}
          onPress={() =>
            setAnchor((value) => (mode === 'week' ? addLocalDays(value, -7) : addLocalMonths(value, -1)))
          }
        />
        <View style={styles.period}>
          <Text variant="titleSmall" style={{ color: palette.text, textAlign: 'center' }}>
            {mode === 'month' ? monthLabel : weekLabel}
          </Text>
          <Button compact mode="text" onPress={() => {
            setAnchor(today);
            setSelected(today);
          }}>
            Сегодня
          </Button>
        </View>
        <IconButton
          accessibilityLabel="Дальше"
          icon="chevron-right"
          iconColor={palette.text}
          onPress={() =>
            setAnchor((value) => (mode === 'week' ? addLocalDays(value, 7) : addLocalMonths(value, 1)))
          }
        />
      </View>
      {mode === 'month' ? (
        <View style={styles.weekdayHeader}>
          {(weekStartsOn === 'monday'
            ? [1, 2, 3, 4, 5, 6, 0]
            : [0, 1, 2, 3, 4, 5, 6]
          ).map((weekday) => (
            <Text
              key={weekday}
              variant="labelSmall"
              style={[styles.monthCellLabel, { color: palette.textMuted }]}>
              {weekdayShortLabel(weekday)}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={mode === 'week' ? styles.week : styles.monthGrid}>
        {dates.map((date) => {
          const dayWorkouts = workouts.filter((view) => view.workout.localDate === date);
          const mark = primaryScheduleMark(dayWorkouts.map((view) => view.workout));
          const label = mark?.shortLabel ?? 'Нет';
          const color = mark?.color ?? palette.textMuted;
          const selectedDay = date === selected;
          const inMonth = sameLocalMonth(date, anchor);
          return (
            <Pressable
              key={date}
              accessibilityRole="button"
              accessibilityLabel={`${weekdayShortLabel(weekdayOfLocalDate(date))} ${date.slice(8)}, ${label}`}
              onPress={() => setSelected(date)}
              style={[
                mode === 'week' ? styles.day : styles.monthDay,
                {
                  backgroundColor: selectedDay ? (isDark ? '#243044' : '#DBEAFE') : 'transparent',
                  borderColor: selectedDay ? palette.primary : 'transparent',
                  opacity: mode === 'month' && !inMonth ? 0.45 : 1,
                },
              ]}>
              {mode === 'week' ? (
                <Text variant="labelSmall" style={{ color: palette.textMuted }}>
                  {weekdayShortLabel(weekdayOfLocalDate(date))}
                </Text>
              ) : null}
              <Text variant="titleSmall" style={{ color: palette.text }}>
                {Number(date.slice(8))}
              </Text>
              <View
                style={[styles.dot, { backgroundColor: mark ? color : 'transparent', borderColor: color }]}
              />
              {mode === 'week' ? (
                <Text variant="labelSmall" style={{ color, fontSize: 10 }}>
                  {label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <Text variant="titleMedium" style={{ color: palette.text }}>
        {formatDisplayDateWithWeekday(selected)}
      </Text>
      {selectedWorkouts.length === 0 ? (
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          На этот день тренировок нет.
        </Text>
      ) : (
        selectedWorkouts.map((view) => (
          <ScheduledWorkoutCard key={view.workout.id} view={view} actions={actions} showOriginalDate />
        ))
      )}
      {activeProgram?.scheduleMode === 'floating' ? (
        <Button mode="contained" contentStyle={styles.hit} onPress={() => void openFloatingSchedule()}>
          Запланировать тренировку
        </Button>
      ) : null}
      {message ? (
        <Text variant="bodyMedium" style={{ color: palette.error }}>
          {message}
        </Text>
      ) : null}
      <FloatingScheduleDialog
        visible={scheduleOpen}
        busy={scheduleBusy}
        error={scheduleError}
        templateName={queue?.templateName ?? null}
        conflictCount={conflictCount}
        onDismiss={() => setScheduleOpen(false)}
        onPreviewDate={(localDate) => {
          void countWorkoutsOnDate(db, localDate, activeProgram?.id).then(setConflictCount);
        }}
        onConfirm={(input) => {
          void confirmFloatingSchedule(input);
        }}
      />
      {actions.dialogs}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 12,
  },
  filterRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  nav: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  period: {
    alignItems: 'center',
    flex: 1,
  },
  week: {
    flexDirection: 'row',
    gap: 4,
  },
  weekdayHeader: {
    flexDirection: 'row',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  monthCellLabel: {
    textAlign: 'center',
    width: '14.28%',
  },
  day: {
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    gap: 2,
    paddingVertical: 4,
  },
  monthDay: {
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    gap: 2,
    paddingVertical: 6,
    width: '14.28%',
  },
  dot: {
    borderRadius: 4,
    borderWidth: 1,
    height: 8,
    width: 8,
  },
  hit: {
    minHeight: 48,
  },
});
