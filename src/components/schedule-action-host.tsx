import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Snackbar } from 'react-native-paper';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { CancelDialog, RescheduleDialog } from '@/components/schedule-dialogs';
import { listScheduleChangeReasons } from '@/database/repositories/schedule-reasons-repository';
import type { ScheduleChangeReason } from '@/domain/schedule/schemas';
import { cancelWorkout } from '@/features/schedule/cancel-workout';
import { rescheduleWorkout } from '@/features/schedule/reschedule-workout';
import { restoreWorkout } from '@/features/schedule/restore-workout';
import type { ScheduledWorkoutView } from '@/features/schedule/load-workout-views';
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';

type ScheduleActionHost = {
  busy: boolean;
  openReschedule: (view: ScheduledWorkoutView) => void;
  openCancel: (view: ScheduledWorkoutView) => void;
  restore: (scheduledWorkoutId: string) => Promise<void>;
  dialogs: ReactNode;
};

export function useScheduleActions(onDone: () => void): ScheduleActionHost {
  const db = useSQLiteContext();
  const [busy, setBusy] = useState(false);
  const [reasons, setReasons] = useState<ScheduleChangeReason[]>([]);
  const [target, setTarget] = useState<ScheduledWorkoutView | null>(null);
  const [mode, setMode] = useState<'reschedule' | 'cancel' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void listScheduleChangeReasons(db)
      .then((rows) => {
        if (!cancelled) {
          setReasons(rows);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setReasons([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [db]);

  function openReschedule(view: ScheduledWorkoutView) {
    setActionError(null);
    setTarget(view);
    setMode('reschedule');
  }

  function openCancel(view: ScheduledWorkoutView) {
    setActionError(null);
    setTarget(view);
    setMode('cancel');
  }

  async function restore(scheduledWorkoutId: string) {
    setBusy(true);
    try {
      await restoreWorkout(db, scheduledWorkoutId);
      setNotice('Тренировка снова в плане.');
      onDone();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function confirmReschedule(localDate: string) {
    if (!target) {
      return;
    }
    setBusy(true);
    try {
      await rescheduleWorkout(db, {
        scheduledWorkoutId: target.workout.id,
        localDate,
      });
      setMode(null);
      setActionError(null);
      setNotice('Дата тренировки изменена.');
      onDone();
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function confirmCancel(input: {
    reasonIds: string[];
    comment: string;
    advanceSequence: boolean;
  }) {
    if (!target) {
      return;
    }
    setBusy(true);
    try {
      await cancelWorkout(db, {
        scheduledWorkoutId: target.workout.id,
        advanceSequence: input.advanceSequence,
        comment: input.comment,
        reasons: input.reasonIds.map((reasonId, index) => ({
          reasonId,
          isPrimary: index === 0,
        })),
      });
      setMode(null);
      setActionError(null);
      setNotice('Тренировка отменена.');
      onDone();
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const dialogs = (
    <>
      <RescheduleDialog
        visible={mode === 'reschedule'}
        busy={busy}
        error={mode === 'reschedule' ? actionError : null}
        onDismiss={() => setMode(null)}
        onConfirm={(localDate) => {
          void confirmReschedule(localDate);
        }}
      />
      <CancelDialog
        visible={mode === 'cancel'}
        busy={busy}
        error={mode === 'cancel' ? actionError : null}
        reasons={reasons}
        allowAdvanceSequence={target?.scheduleMode === 'floating'}
        onDismiss={() => setMode(null)}
        onConfirm={(input) => {
          void confirmCancel(input);
        }}
      />
      <Snackbar visible={notice !== null} onDismiss={() => setNotice(null)} duration={4000}>
        {notice ?? ''}
      </Snackbar>
    </>
  );

  return { busy, openReschedule, openCancel, restore, dialogs };
}

export function WorkoutActionRow({
  view,
  actions,
}: {
  view: ScheduledWorkoutView;
  actions: Pick<ScheduleActionHost, 'openReschedule' | 'openCancel' | 'restore' | 'busy'>;
}) {
  const status = view.workout.status;
  return (
    <View style={actionStyles.row}>
      <Button
        compact
        mode="text"
        onPress={() => router.push(appHref(`/schedule/${view.workout.id}`))}>
        Подробнее
      </Button>
      {status === 'PLANNED' ? (
        <>
          <Button compact mode="text" disabled={actions.busy} onPress={() => actions.openReschedule(view)}>
            Перенести
          </Button>
          <Button compact mode="text" disabled={actions.busy} onPress={() => actions.openCancel(view)}>
            Отменить
          </Button>
        </>
      ) : null}
      {status === 'CANCELLED' ? (
        <Button
          compact
          mode="text"
          disabled={actions.busy}
          onPress={() => {
            void actions.restore(view.workout.id);
          }}>
          Вернуть
        </Button>
      ) : null}
    </View>
  );
}

const actionStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
