import { router } from 'expo-router';

import { WorkoutCard } from '@/components/workout-card';
import type { OverflowMenuItem } from '@/components/ui/overflow-menu';
import { isReopenableWorkoutSessionStatus } from '@/domain/workout/lifecycle';
import type { WorkoutSession } from '@/domain/workout/schemas';
import type { ScheduledWorkoutView } from '@/features/schedule/load-workout-views';
import type { TodayWorkoutEntry } from '@/features/today/today-workout-entries';
import { formatDisplayDateWithWeekday } from '@/utils/display-date';
import { appHref } from '@/utils/route-params';

type ScheduleActions = {
  openReschedule: (view: ScheduledWorkoutView) => void;
  openCancel: (view: ScheduledWorkoutView) => void;
  restore: (scheduledWorkoutId: string) => Promise<void>;
  busy: boolean;
};

export type TodayWorkoutCardHandlers = {
  onStartScheduled: (scheduledWorkoutId: string) => void;
  onOpenSession: (sessionId: string) => void;
  onReopenSession: (session: WorkoutSession) => void;
  onPauseSession: (sessionId: string) => void;
  onResumeExecution: (sessionId: string) => void;
  onCompleteSession: (sessionId: string) => void;
};

type TodayWorkoutCardProps = {
  entry: TodayWorkoutEntry;
  actions: ScheduleActions;
  handlers: TodayWorkoutCardHandlers;
  /** Есть ли любая открытая сессия в приложении. */
  hasOpenSession: boolean;
  /** Id открытой сессии, если есть. */
  openSessionId: string | null;
  startBusy: boolean;
};

const OPEN_BLOCK_REASON = 'есть открытая';

function programSubtitle(view: ScheduledWorkoutView): string {
  if (view.cycleNumber != null) {
    return `${view.programName} · цикл ${view.cycleNumber}`;
  }
  return view.programName;
}

export function TodayWorkoutCard({
  entry,
  actions,
  handlers,
  hasOpenSession,
  openSessionId,
  startBusy,
}: TodayWorkoutCardProps) {
  if (entry.kind === 'free') {
    return (
      <FreeTodayCard
        entry={entry}
        handlers={handlers}
        hasOpenSession={hasOpenSession}
        openSessionId={openSessionId}
        startBusy={startBusy}
      />
    );
  }

  const { view, session, userStatus, metrics } = entry;
  const isThisOpen = Boolean(session && openSessionId === session.id);
  const otherOpenBlocks = hasOpenSession && !isThisOpen;
  const scheduleStatus = view.workout.status;

  const openDetails = () => router.push(appHref(`/schedule/${view.workout.id}`));
  const openResultOrSession = () => {
    if (session) {
      handlers.onOpenSession(session.id);
      return;
    }
    openDetails();
  };

  const onCardPress = () => {
    if (userStatus === 'IN_PROGRESS' || userStatus === 'PAUSED') {
      if (session) {
        handlers.onOpenSession(session.id);
      }
      return;
    }
    if (
      userStatus === 'COMPLETED' ||
      userStatus === 'PARTIALLY_COMPLETED' ||
      userStatus === 'ABANDONED'
    ) {
      openResultOrSession();
      return;
    }
    openDetails();
  };

  const menuItems: OverflowMenuItem[] = [];

  if (userStatus === 'PLANNED' || (userStatus === 'MISSED' && !session)) {
    menuItems.push({
      key: 'start',
      title: 'Начать тренировку',
      disabled: otherOpenBlocks || startBusy || actions.busy,
      disabledReason: otherOpenBlocks ? OPEN_BLOCK_REASON : undefined,
      onPress: () => handlers.onStartScheduled(view.workout.id),
    });
    menuItems.push({
      key: 'details',
      title: 'Подробнее',
      onPress: openDetails,
    });
    if (scheduleStatus === 'PLANNED') {
      menuItems.push({
        key: 'reschedule',
        title: 'Перенести тренировку',
        disabled: actions.busy,
        onPress: () => actions.openReschedule(view),
      });
      menuItems.push({
        key: 'cancel',
        title: 'Отменить тренировку',
        destructive: true,
        disabled: actions.busy,
        onPress: () => actions.openCancel(view),
      });
    }
  } else if (userStatus === 'IN_PROGRESS' && session) {
    menuItems.push({
      key: 'continue',
      title: 'Продолжить тренировку',
      onPress: () => handlers.onOpenSession(session.id),
    });
    menuItems.push({
      key: 'pause',
      title: 'Приостановить тренировку',
      disabled: startBusy,
      onPress: () => handlers.onPauseSession(session.id),
    });
    menuItems.push({
      key: 'complete',
      title: 'Завершить тренировку',
      disabled: startBusy,
      onPress: () => handlers.onCompleteSession(session.id),
    });
    menuItems.push({
      key: 'details',
      title: 'Подробнее',
      onPress: openDetails,
    });
  } else if (userStatus === 'PAUSED' && session) {
    menuItems.push({
      key: 'open',
      title: 'Открыть тренировку',
      onPress: () => handlers.onOpenSession(session.id),
    });
    menuItems.push({
      key: 'resume',
      title: 'Возобновить выполнение',
      disabled: startBusy,
      onPress: () => handlers.onResumeExecution(session.id),
    });
    menuItems.push({
      key: 'complete',
      title: 'Завершить тренировку',
      disabled: startBusy,
      onPress: () => handlers.onCompleteSession(session.id),
    });
  } else if (
    userStatus === 'PARTIALLY_COMPLETED' ||
    userStatus === 'COMPLETED' ||
    userStatus === 'ABANDONED'
  ) {
    if (session) {
      menuItems.push({
        key: 'result',
        title: 'Открыть результат',
        onPress: () => handlers.onOpenSession(session.id),
      });
      if (isReopenableWorkoutSessionStatus(session.status)) {
        menuItems.push({
          key: 'reopen',
          title: 'Возобновить тренировку',
          disabled: otherOpenBlocks || startBusy,
          disabledReason: otherOpenBlocks ? OPEN_BLOCK_REASON : undefined,
          onPress: () => handlers.onReopenSession(session),
        });
      }
    }
    menuItems.push({
      key: 'history',
      title: 'История изменений',
      onPress: openDetails,
    });
  } else if (userStatus === 'CANCELLED') {
    menuItems.push({
      key: 'details',
      title: 'Подробнее',
      onPress: openDetails,
    });
    if (scheduleStatus === 'CANCELLED') {
      menuItems.push({
        key: 'restore',
        title: 'Вернуть в план',
        disabled: actions.busy,
        onPress: () => {
          void actions.restore(view.workout.id);
        },
      });
    }
  } else if (userStatus === 'MISSED') {
    menuItems.push({
      key: 'details',
      title: 'Подробнее',
      onPress: openDetails,
    });
    if (!session) {
      menuItems.push({
        key: 'start',
        title: 'Начать тренировку',
        disabled: otherOpenBlocks || startBusy,
        disabledReason: otherOpenBlocks ? OPEN_BLOCK_REASON : undefined,
        onPress: () => handlers.onStartScheduled(view.workout.id),
      });
    }
  }

  const statusNote = view.workout.isRescheduled ? 'перенесена' : null;

  return (
    <WorkoutCard
      title={view.templateName}
      subtitle={programSubtitle(view)}
      userStatus={userStatus}
      statusNote={statusNote}
      metrics={metrics}
      onPress={onCardPress}
      menuItems={menuItems}
      accessibilityLabel={view.templateName}
    />
  );
}

function FreeTodayCard(props: {
  entry: Extract<TodayWorkoutEntry, { kind: 'free' }>;
  handlers: TodayWorkoutCardHandlers;
  hasOpenSession: boolean;
  openSessionId: string | null;
  startBusy: boolean;
}) {
  const { entry, handlers, hasOpenSession, openSessionId, startBusy } = props;
  const { session, userStatus, metrics } = entry;
  const isThisOpen = openSessionId === session.id;
  const otherOpenBlocks = hasOpenSession && !isThisOpen;

  const onCardPress = () => handlers.onOpenSession(session.id);

  const menuItems: OverflowMenuItem[] = [];

  if (userStatus === 'IN_PROGRESS') {
    menuItems.push({
      key: 'continue',
      title: 'Продолжить тренировку',
      onPress: () => handlers.onOpenSession(session.id),
    });
    menuItems.push({
      key: 'pause',
      title: 'Приостановить тренировку',
      disabled: startBusy,
      onPress: () => handlers.onPauseSession(session.id),
    });
    menuItems.push({
      key: 'complete',
      title: 'Завершить тренировку',
      disabled: startBusy,
      onPress: () => handlers.onCompleteSession(session.id),
    });
  } else if (userStatus === 'PAUSED') {
    menuItems.push({
      key: 'open',
      title: 'Открыть тренировку',
      onPress: () => handlers.onOpenSession(session.id),
    });
    menuItems.push({
      key: 'resume',
      title: 'Возобновить выполнение',
      disabled: startBusy,
      onPress: () => handlers.onResumeExecution(session.id),
    });
    menuItems.push({
      key: 'complete',
      title: 'Завершить тренировку',
      disabled: startBusy,
      onPress: () => handlers.onCompleteSession(session.id),
    });
  } else {
    menuItems.push({
      key: 'result',
      title: 'Открыть результат',
      onPress: () => handlers.onOpenSession(session.id),
    });
    if (isReopenableWorkoutSessionStatus(session.status)) {
      menuItems.push({
        key: 'reopen',
        title: 'Возобновить тренировку',
        disabled: otherOpenBlocks || startBusy,
        disabledReason: otherOpenBlocks ? OPEN_BLOCK_REASON : undefined,
        onPress: () => handlers.onReopenSession(session),
      });
    }
  }

  const subtitle = entry.linkedPlanDate
    ? `Факт · план на ${formatDisplayDateWithWeekday(entry.linkedPlanDate)}`
    : 'Вне программы';

  return (
    <WorkoutCard
      title={session.title}
      subtitle={subtitle}
      userStatus={userStatus}
      metrics={metrics}
      onPress={onCardPress}
      menuItems={menuItems}
      accessibilityLabel={session.title}
    />
  );
}
