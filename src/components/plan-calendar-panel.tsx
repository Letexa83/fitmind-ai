import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { Button, SegmentedButtons, Text } from 'react-native-paper';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { FloatingScheduleDialog } from '@/components/schedule-dialogs';
import { useScheduleActions, WorkoutActionRow } from '@/components/schedule-action-host';
import { getActiveProgram } from '@/database/repositories/programs-repository';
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
import { primaryScheduleMark, scheduleMark } from '@/features/schedule/status-mark';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useAppStore } from '@/stores/app-store';
import { errorMessage } from '@/utils/error-message';
import { formatDisplayDateWithWeekday } from '@/utils/display-date';
import { toLocalDateString } from '@/utils/datetime';

type CalendarMode = 'week' | 'month';

export function PlanCalendarPanel() {
  const db = useSQLiteContext();
  const { palette, isDark } = useResolvedTheme();
  const weekStartsOn = useAppStore((state) => state.settings.weekStartsOn);
  const [mode, setMode] = useState<CalendarMode>('week');
  const [anchor, setAnchor] = useState(() => toLocalDateString());
  const [selected, setSelected] = useState(() => toLocalDateString());
  const [program, setProgram] = useState<Program | null>(null);
  const [workouts, setWorkouts] = useState<ScheduledWorkoutView[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [queue, setQueue] = useState<FloatingQueuePreview | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [conflictCount, setConflictCount] = useState(0);

  const refresh = useCallback(async () => {
    let warning: string | null = null;
    try {
      await runScheduleMaintenance(db);
    } catch (error) {
      warning = errorMessage(error);
    }
    try {
      const active = await getActiveProgram(db);
      setProgram(active);
      setQueue(active?.scheduleMode === 'floating' ? await peekFloatingQueue(db) : null);
      if (!active) {
        setWorkouts([]);
        setMessage(warning);
        return;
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
          fromLocalDate: start,
          toLocalDate: end,
          programId: active.id,
        }),
      );
      setMessage(warning);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }, [anchor, db, mode, weekStartsOn]);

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

  async function openFloatingSchedule() {
    setScheduleError(null);
    const preview = await peekFloatingQueue(db);
    setQueue(preview);
    setConflictCount(await countWorkoutsOnDate(db, selected, program?.id));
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
      <SegmentedButtons
        value={mode}
        onValueChange={(value) => setMode(value as CalendarMode)}
        buttons={[
          { value: 'week', label: 'Неделя' },
          { value: 'month', label: 'Месяц' },
        ]}
      />
      <View style={styles.nav}>
        <Button
          mode="text"
          onPress={() =>
            setAnchor((value) => (mode === 'week' ? addLocalDays(value, -7) : addLocalMonths(value, -1)))
          }>
          Назад
        </Button>
        <Button
          mode="text"
          onPress={() => {
            setAnchor(today);
            setSelected(today);
          }}>
          {mode === 'week' ? 'Эта неделя' : 'Этот месяц'}
        </Button>
        <Button
          mode="text"
          onPress={() =>
            setAnchor((value) => (mode === 'week' ? addLocalDays(value, 7) : addLocalMonths(value, 1)))
          }>
          Дальше
        </Button>
      </View>
      {!program ? (
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Нет активной программы. Опубликуйте программу с тренировочным днём и сделайте её активной.
        </Text>
      ) : (
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          {mode === 'month' ? `${program.name} · ${monthLabel}` : program.name}
        </Text>
      )}
      {mode === 'month' ? (
        <View style={styles.weekdayHeader}>
          {(weekStartsOn === 'monday'
            ? [1, 2, 3, 4, 5, 6, 0]
            : [0, 1, 2, 3, 4, 5, 6]
          ).map((weekday) => (
            <Text key={weekday} variant="labelSmall" style={[styles.monthCellLabel, { color: palette.textMuted }]}>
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
              <View style={[styles.dot, { backgroundColor: mark ? color : 'transparent', borderColor: color }]} />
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
        selectedWorkouts.map((view) => {
          const mark = scheduleMark(view.workout);
          return (
            <View key={view.workout.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text variant="titleSmall" style={{ color: palette.text }}>
                {view.templateName}
              </Text>
              <Text variant="bodySmall" style={{ color: mark.color }}>
                {mark.label}
              </Text>
              <WorkoutActionRow view={view} actions={actions} />
            </View>
          );
        })
      )}
      {program?.scheduleMode === 'floating' ? (
        <Button mode="contained" onPress={() => void openFloatingSchedule()}>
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
          void countWorkoutsOnDate(db, localDate, program?.id).then(setConflictCount);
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
  nav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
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
  card: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
    padding: 12,
  },
});
