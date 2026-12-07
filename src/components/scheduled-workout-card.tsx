import { router } from 'expo-router';

import { WorkoutCard } from '@/components/workout-card';
import type { OverflowMenuItem } from '@/components/ui/overflow-menu';
import type { ScheduledWorkoutView } from '@/features/schedule/load-workout-views';
import { resolveUserFacingWorkoutStatus } from '@/features/workout/resolve-user-facing-status';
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

function programSubtitle(view: ScheduledWorkoutView, showOriginalDate: boolean): string {
  const parts: string[] = [];
  if (view.cycleNumber != null) {
    parts.push(`${view.programName} · цикл ${view.cycleNumber}`);
  } else {
    parts.push(view.programName);
  }
  if (showOriginalDate && view.workout.isRescheduled) {
    parts.push(`было ${formatDisplayDateWithWeekday(view.workout.originalLocalDate)}`);
  }
  return parts.join(' · ');
}

/**
 * Карточка слота календаря — тот же визуальный стандарт, что на «Сегодня».
 * Действия только в меню «⋯».
 */
export function ScheduledWorkoutCard({
  view,
  actions,
  showOriginalDate = false,
}: ScheduledWorkoutCardProps) {
  const status = view.workout.status;
  const userStatus = resolveUserFacingWorkoutStatus({ scheduleStatus: status });

  function openDetails() {
    router.push(appHref(`/schedule/${view.workout.id}`));
  }

  const menuItems: OverflowMenuItem[] = [
    {
      key: 'details',
      title: 'Подробнее',
      onPress: openDetails,
    },
  ];

  if (status === 'PLANNED') {
    menuItems.push(
      {
        key: 'reschedule',
        title: 'Перенести тренировку',
        disabled: actions.busy,
        onPress: () => actions.openReschedule(view),
      },
      {
        key: 'cancel',
        title: 'Отменить тренировку',
        destructive: true,
        disabled: actions.busy,
        onPress: () => actions.openCancel(view),
      },
    );
  }

  if (status === 'CANCELLED') {
    menuItems.push({
      key: 'restore',
      title: 'Вернуть в план',
      disabled: actions.busy,
      onPress: () => {
        void actions.restore(view.workout.id);
      },
    });
  }

  menuItems.push(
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
  );

  return (
    <WorkoutCard
      title={view.templateName}
      subtitle={programSubtitle(view, showOriginalDate)}
      userStatus={userStatus}
      statusNote={view.workout.isRescheduled ? 'перенесена' : null}
      onPress={openDetails}
      menuItems={menuItems}
      accessibilityLabel={view.templateName}
    />
  );
}
