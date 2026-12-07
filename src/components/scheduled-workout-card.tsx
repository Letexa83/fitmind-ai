import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { router } from 'expo-router';

import { OverflowMenu } from '@/components/ui/overflow-menu';
import type { ScheduledWorkoutView } from '@/features/schedule/load-workout-views';
import { formatCyclePeriodShort } from '@/features/planning/cycle-label';
import { scheduleMark } from '@/features/schedule/status-mark';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useCalendarUiStore } from '@/stores/calendar-ui-store';
import { formatDisplayDateWithWeekday } from '@/utils/display-date';
import { appHref } from '@/utils/route-params';

type ScheduleActions = {
  openReschedule: (view: ScheduledWorkoutView) => void;
  openCancel: (view: ScheduledWorkoutView) => void;
  restore: (scheduledWorkoutId: string) => Promise<void>;
  busy: boolean;
};

type ScheduledWorkoutCardProps = {
  view: ScheduledWorkoutView;
  actions: ScheduleActions;
  showOriginalDate?: boolean;
};

export function ScheduledWorkoutCard({
  view,
  actions,
  showOriginalDate = false,
}: ScheduledWorkoutCardProps) {
  const { palette } = useResolvedTheme();
  const mark = scheduleMark(view.workout);
  const status = view.workout.status;

  function openDetails() {
    router.push(appHref(`/schedule/${view.workout.id}`));
  }

  const menuItems = [
    {
      key: 'details',
      title: 'Подробнее',
      onPress: openDetails,
    },
    ...(status === 'PLANNED'
      ? [
          {
            key: 'reschedule',
            title: 'Перенести',
            onPress: () => actions.openReschedule(view),
          },
          {
            key: 'cancel',
            title: 'Отменить',
            onPress: () => actions.openCancel(view),
            destructive: true,
          },
        ]
      : []),
    ...(status === 'CANCELLED'
      ? [
          {
            key: 'restore',
            title: 'Вернуть в план',
            onPress: () => {
              void actions.restore(view.workout.id);
            },
          },
        ]
      : []),
    {
      key: 'cycle',
      title: 'Перейти к тренировочному циклу',
      onPress: () => {
        useCalendarUiStore.getState().openWithFilter({
          programId: view.workout.programId,
          planningCycleId: view.workout.planningCycleId,
        });
        router.push('/program');
      },
    },
    {
      key: 'history',
      title: 'История изменений',
      onPress: openDetails,
    },
  ];

  return (
    <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={styles.topRow}>
        <View style={[styles.accent, { backgroundColor: palette.success }]} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Подробнее: ${view.templateName}`}
          onPress={openDetails}
          style={styles.info}>
          <Text variant="titleSmall" style={{ color: palette.text }}>
            {view.templateName}
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            {view.cycleStartDate
              ? `${view.programName} · ${formatCyclePeriodShort({
                  startDate: view.cycleStartDate,
                  endDate: view.cycleEndDate,
                })}`
              : view.programName}
          </Text>
          <Text variant="bodySmall" style={{ color: mark.color }}>
            {mark.label}
          </Text>
          {showOriginalDate && view.workout.isRescheduled ? (
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {`Было: ${formatDisplayDateWithWeekday(view.workout.originalLocalDate)}`}
            </Text>
          ) : null}
          <Text variant="labelSmall" style={{ color: palette.primary }}>
            Подробнее ›
          </Text>
        </Pressable>
        <OverflowMenu accessibilityLabel="Действия тренировки" items={menuItems} />
      </View>

      {status === 'PLANNED' ? (
        <View style={styles.actions}>
          <Button
            mode="outlined"
            compact
            icon="calendar-arrow-right"
            disabled={actions.busy}
            contentStyle={styles.actionHit}
            onPress={() => actions.openReschedule(view)}>
            Перенести
          </Button>
          <Button
            mode="text"
            compact
            icon="close-circle-outline"
            disabled={actions.busy}
            textColor={palette.error}
            contentStyle={styles.actionHit}
            onPress={() => actions.openCancel(view)}>
            Отменить
          </Button>
        </View>
      ) : null}
      {status === 'CANCELLED' ? (
        <Button
          mode="outlined"
          compact
          disabled={actions.busy}
          contentStyle={styles.actionHit}
          onPress={() => {
            void actions.restore(view.workout.id);
          }}>
          Вернуть в план
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
    padding: 12,
  },
  topRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
  },
  accent: {
    borderRadius: 2,
    marginTop: 4,
    minHeight: 40,
    width: 4,
  },
  info: {
    flex: 1,
    gap: 2,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionHit: {
    minHeight: 48,
  },
});
