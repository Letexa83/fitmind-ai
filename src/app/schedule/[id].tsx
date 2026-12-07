import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { useScheduleActions, WorkoutActionRow } from '@/components/schedule-action-host';
import { WorkoutStatusRow } from '@/components/workout-status-row';
import {
  listScheduleEventReasons,
  listScheduleEvents,
} from '@/database/repositories/schedule-events-repository';
import { getScheduledWorkout } from '@/database/repositories/scheduled-workouts-repository';
import { SCHEDULE_EVENT_TYPE_LABEL, SCHEDULE_ORIGIN_LABEL } from '@/domain/schedule/constants';
import type { ScheduleEvent, ScheduleEventReason } from '@/domain/schedule/schemas';
import type { WorkoutSessionStatus } from '@/domain/workout/constants';
import {
  hydrateScheduledWorkouts,
  type ScheduledWorkoutView,
} from '@/features/schedule/load-workout-views';
import {
  findActiveSessionByScheduledWorkoutId,
  getWorkoutSession,
} from '@/database/repositories/workout-sessions-repository';
import { isReopenableWorkoutSessionStatus } from '@/domain/workout/lifecycle';
import { openOrStartScheduledWorkout } from '@/features/workout/open-or-start-scheduled';
import { resolveUserFacingWorkoutStatus } from '@/features/workout/resolve-user-facing-status';
import { reopenWorkoutSession } from '@/features/workout/reopen-session';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { toLocalDateString } from '@/utils/datetime';
import { formatDisplayDateTimeFromIso, formatDisplayDateWithWeekday } from '@/utils/display-date';
import { errorMessage } from '@/utils/error-message';
import { appHref, oneParam } from '@/utils/route-params';

type EventView = {
  event: ScheduleEvent;
  reasons: ScheduleEventReason[];
};

export default function ScheduledWorkoutScreen() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const workoutId = oneParam(params.id);
  const [view, setView] = useState<ScheduledWorkoutView | null>(null);
  const [events, setEvents] = useState<EventView[]>([]);
  const [missing, setMissing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [linkedSessionId, setLinkedSessionId] = useState<string | null>(null);
  const [linkedSessionStatus, setLinkedSessionStatus] = useState<WorkoutSessionStatus | null>(
    null,
  );
  const [linkedReopenable, setLinkedReopenable] = useState(false);
  const [startBusy, setStartBusy] = useState(false);

  const load = useCallback(async () => {
    if (!workoutId) {
      setMissing(true);
      return;
    }
    const workout = await getScheduledWorkout(db, workoutId);
    if (!workout) {
      setView(null);
      setEvents([]);
      setMissing(true);
      return;
    }
    const [hydrated] = await hydrateScheduledWorkouts(db, [workout]);
    setView(hydrated ?? null);
    setMissing(hydrated === undefined);
    const linked = await findActiveSessionByScheduledWorkoutId(db, workout.id);
    setLinkedSessionId(linked?.id ?? null);
    if (linked) {
      const full = await getWorkoutSession(db, linked.id);
      setLinkedSessionStatus(full?.status ?? linked.status);
      setLinkedReopenable(
        Boolean(
          full &&
            isReopenableWorkoutSessionStatus(full.status) &&
            full.localDate === toLocalDateString(),
        ),
      );
    } else {
      setLinkedSessionStatus(null);
      setLinkedReopenable(false);
    }

    const rows = await listScheduleEvents(db, workout.id);
    const withReasons: EventView[] = [];
    for (const event of rows) {
      withReasons.push({
        event,
        reasons: await listScheduleEventReasons(db, event.id),
      });
    }
    setEvents(withReasons);
  }, [db, workoutId]);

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

  const actions = useScheduleActions(() => {
    void load();
  });
  const userStatus = view
    ? resolveUserFacingWorkoutStatus({
        scheduleStatus: view.workout.status,
        sessionStatus: linkedSessionStatus,
      })
    : null;

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ title: view?.templateName ?? 'Тренировка' }} />
      <ScrollView contentContainerStyle={styles.content}>
        {!view ? (
          <Text variant="bodyLarge" style={{ color: palette.textMuted }}>
            {missing ? 'Тренировка не найдена.' : 'Загрузка…'}
          </Text>
        ) : (
          <>
            <Text variant="headlineSmall" style={{ color: palette.text }}>
              {view.templateName}
            </Text>
            <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
              {view.cycleNumber != null
                ? `${view.programName} · цикл ${view.cycleNumber}`
                : view.programName}
            </Text>
            <Text variant="bodyLarge" style={{ color: palette.text }}>
              {formatDisplayDateWithWeekday(view.workout.localDate)}
            </Text>
            {userStatus ? (
              <WorkoutStatusRow
                status={userStatus}
                note={view.workout.isRescheduled ? 'перенесена' : null}
              />
            ) : null}
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {SCHEDULE_ORIGIN_LABEL[view.workout.origin]}
            </Text>
            {view.workout.isRescheduled ? (
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                {`Исходная дата: ${formatDisplayDateWithWeekday(view.workout.originalLocalDate)}`}
              </Text>
            ) : null}
            {view.items.length === 0 ? (
              <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                В шаблоне этого дня нет упражнений.
              </Text>
            ) : (
              view.items.map((item) => (
                <View key={item.id}>
                  <Text variant="bodyLarge" style={{ color: palette.text }}>
                    {item.name}
                  </Text>
                  <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                    {item.summary}
                  </Text>
                </View>
              ))
            )}
            {view.workout.status === 'IN_PROGRESS' && linkedSessionId ? (
              <Button
                mode="contained"
                onPress={() => router.push(appHref(`/workout/${linkedSessionId}`))}>
                Продолжить тренировку
              </Button>
            ) : null}
            {(view.workout.status === 'PLANNED' || view.workout.status === 'MISSED') &&
            !linkedSessionId ? (
              <Button
                mode="contained"
                disabled={startBusy}
                onPress={() => {
                  void (async () => {
                    setStartBusy(true);
                    setMessage(null);
                    try {
                      const result = await openOrStartScheduledWorkout(db, view.workout.id);
                      if (result.blockedOpenSession) {
                        Alert.alert(
                          'Сейчас выполняется другая тренировка',
                          `«${result.blockedOpenSession.title}». Её нужно продолжить или завершить — иначе эта плановая не начнётся.`,
                          [
                            { text: 'Отмена', style: 'cancel' },
                            {
                              text: 'К текущей',
                              onPress: () =>
                                router.push(appHref(`/workout/${result.blockedOpenSession!.id}`)),
                            },
                          ],
                        );
                        return;
                      }
                      router.push(appHref(`/workout/${result.session.id}`));
                    } catch (error) {
                      const text = errorMessage(error);
                      if (text.includes('Подтвердите ранний старт')) {
                        Alert.alert('Ранний старт', text, [
                          { text: 'Отмена', style: 'cancel' },
                          {
                            text: 'Начать сейчас',
                            onPress: () => {
                              void openOrStartScheduledWorkout(db, view.workout.id, {
                                confirmEarlyStart: true,
                              }).then((result) => {
                                if (!result.blockedOpenSession) {
                                  router.push(appHref(`/workout/${result.session.id}`));
                                }
                              });
                            },
                          },
                        ]);
                      } else {
                        setMessage(text);
                      }
                    } finally {
                      setStartBusy(false);
                    }
                  })();
                }}>
                Начать тренировку
              </Button>
            ) : null}
            {linkedSessionId &&
            (view.workout.status === 'COMPLETED' ||
              view.workout.status === 'PARTIALLY_COMPLETED' ||
              view.workout.status === 'ABANDONED') ? (
              <>
                <Button
                  mode="outlined"
                  onPress={() => router.push(appHref(`/workout/${linkedSessionId}`))}>
                  Открыть результат
                </Button>
                {linkedReopenable ? (
                  <Button
                    mode="contained"
                    disabled={startBusy}
                    onPress={() => {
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
                                  const result = await reopenWorkoutSession(db, linkedSessionId);
                                  if (result.kind === 'blocked_other_open') {
                                    Alert.alert(
                                      'Сейчас выполняется другая тренировка',
                                      `«${result.openSession.title}». Сначала продолжите или завершите её — возобновление этой тренировки пока недоступно.`,
                                      [
                                        { text: 'Отмена', style: 'cancel' },
                                        {
                                          text: 'К текущей',
                                          onPress: () =>
                                            router.push(
                                              appHref(`/workout/${result.openSession.id}`),
                                            ),
                                        },
                                      ],
                                    );
                                    return;
                                  }
                                  router.push(appHref(`/workout/${result.session.id}`));
                                  await load();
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
                    }}>
                    Возобновить тренировку
                  </Button>
                ) : null}
              </>
            ) : null}
            <WorkoutActionRow view={view} actions={actions} />
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: historyOpen }}
              onPress={() => setHistoryOpen((open) => !open)}
              style={styles.historyHeader}>
              <Text variant="titleMedium" style={{ color: palette.text, flex: 1 }}>
                История изменений
              </Text>
              <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                {events.length > 0 ? `${events.length} · ` : ''}
                {historyOpen ? 'свернуть' : 'развернуть'}
              </Text>
            </Pressable>
            {historyOpen ? (
              events.length === 0 ? (
                <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                  Событий пока нет.
                </Text>
              ) : (
                events.map(({ event, reasons }) => (
                  <View
                    key={event.id}
                    style={[
                      styles.eventCard,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}>
                    <Text variant="bodyLarge" style={{ color: palette.text }}>
                      {SCHEDULE_EVENT_TYPE_LABEL[event.eventType]}
                    </Text>
                    {event.fromLocalDate || event.toLocalDate ? (
                      <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                        {[event.fromLocalDate, event.toLocalDate]
                          .filter((value): value is string => Boolean(value))
                          .map((value) => formatDisplayDateWithWeekday(value))
                          .join(' → ')}
                      </Text>
                    ) : null}
                    <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                      {formatDisplayDateTimeFromIso(event.occurredAt)}
                    </Text>
                    {reasons.length > 0 ? (
                      <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                        {reasons
                          .map((reason) =>
                            reason.isPrimary
                              ? `${reason.nameSnapshot} (основная)`
                              : reason.nameSnapshot,
                          )
                          .join(', ')}
                      </Text>
                    ) : null}
                    {event.comment ? (
                      <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                        {event.comment}
                      </Text>
                    ) : null}
                  </View>
                ))
              )
            ) : null}
          </>
        )}
        {message ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {message}
          </Text>
        ) : null}
      </ScrollView>
      {actions.dialogs}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    gap: 10,
    padding: 16,
    paddingBottom: 32,
  },
  historyHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 4,
  },
  eventCard: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
    padding: 12,
  },
});
