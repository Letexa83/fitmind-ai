import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Button, Text } from 'react-native-paper';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RestTimerBar } from '@/components/workout/rest-timer-bar';
import { SessionExercisePreviewCard } from '@/components/workout/session-exercise-preview-card';
import { StrengthSetsPanel } from '@/components/workout/strength-sets-panel';
import { WorkoutStatusRow } from '@/components/workout-status-row';
import { OverflowMenu } from '@/components/ui/overflow-menu';
import { getAppSettings } from '@/database/repositories/settings-repository';
import { listStrengthSetsByWorkoutItem } from '@/database/repositories/strength-sets-repository';
import { listWorkoutItemsBySession } from '@/database/repositories/workout-items-repository';
import {
  countConfirmedResults,
  getWorkoutSession,
} from '@/database/repositories/workout-sessions-repository';
import type { WeightAccountingMode } from '@/domain/workout/constants';
import type { StrengthSet, WorkoutItem, WorkoutSession } from '@/domain/workout/schemas';
import {
  computeActiveDurationSeconds,
  isReopenableWorkoutSessionStatus,
} from '@/domain/workout/lifecycle';
import { computeStrengthVolume } from '@/domain/workout/strength-volume';
import { planLoadParamsSchema } from '@/domain/programs/load-params';
import {
  clearActiveWorkoutItemPreference,
  getActiveWorkoutItemPreference,
  setActiveWorkoutItemPreference,
} from '@/features/workout/active-item-preference';
import { addWorkingSetToItem } from '@/features/workout/add-exercise-to-session';
import { completeWorkoutItem } from '@/features/workout/complete-workout-item';
import { completeWorkoutSession } from '@/features/workout/complete-session';
import { confirmStrengthSet } from '@/features/workout/confirm-strength-set';
import { discardWorkoutSession } from '@/features/workout/discard-session';
import {
  addStrengthSetToItem,
  editConfirmedStrengthSet,
  removeStrengthSet,
  setWeightAccountingModeForItem,
  unconfirmStrengthSet,
} from '@/features/workout/manage-strength-sets';
import { setSessionRestOverrideForItem } from '@/features/workout/session-rest-override';
import {
  readSessionRestOverride,
  resolveRestForWorkoutItem,
} from '@/features/workout/resolve-rest-settings';
import type { RestPolicy } from '@/domain/workout/rest-policy';
import { pauseWorkoutSession, resumeWorkoutSession } from '@/features/workout/pause-resume-session';
import {
  findPreviousComparableResult,
  type PreviousComparableResult,
} from '@/features/workout/previous-comparable-result';
import { reopenWorkoutSession } from '@/features/workout/reopen-session';
import { skipWorkoutItem } from '@/features/workout/replace-and-skip';
import {
  adjustRestTimer,
  getRestTimerViewForSession,
  pauseRestTimer,
  resolveDefaultRestDurationMs,
  resumeRestTimer,
  skipRestTimer,
  startRestTimer,
  type RestTimerView,
} from '@/features/workout/rest-timer';
import {
  cancelRestTimerNotification,
  scheduleRestTimerNotification,
  signalRestTimerCompleted,
} from '@/features/workout/rest-timer-feedback';
import {
  resolveActiveWorkoutItemId,
  suggestNextIncompleteItemId,
  type WorkoutItemWithSets,
} from '@/features/workout/resolve-active-item';
import {
  countFullyCompletedExercises,
  partitionSessionExercises,
  resolveUserFacingExerciseStatus,
} from '@/features/workout/resolve-exercise-item-status';
import { resumeWorkoutItem } from '@/features/workout/resume-workout-item';
import { resolveUserFacingWorkoutStatus } from '@/features/workout/resolve-user-facing-status';
import {
  EXERCISE_STATUS_COLOR,
  EXERCISE_STATUS_ICON,
  EXERCISE_STATUS_LABEL,
} from '@/theme/workout-item-status';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { buildSessionCompletionSummary } from '@/features/workout/session-completion-summary';
import {
  logWorkoutDiagnostic,
  toUserFacingWorkoutError,
} from '@/features/workout/user-facing-workout-error';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useAppStore } from '@/stores/app-store';
import type { RirSelection } from '@/domain/workout/rir';
import { toLocalDateString } from '@/utils/datetime';
import { formatDurationHms } from '@/utils/format-duration';
import { appHref, oneParam } from '@/utils/route-params';

function equipmentNameFromItem(item: WorkoutItem): string | null {
  if (!item.equipmentSnapshotJson) {
    return null;
  }
  try {
    const parsed = JSON.parse(item.equipmentSnapshotJson) as {
      name?: string;
      unavailable?: boolean;
    };
    if (parsed.unavailable) {
      return 'Оборудование недоступно в справочнике';
    }
    return parsed.name?.trim() || null;
  } catch {
    return null;
  }
}

function weightModeFromSets(sets: readonly StrengthSet[]): WeightAccountingMode {
  return sets[0]?.weightAccountingMode ?? 'UNSUPPORTED';
}

function plannedWorkingFromItem(item: WorkoutItem): number | null {
  if (item.loadKind !== 'strength') {
    return null;
  }
  try {
    const parsed = planLoadParamsSchema.safeParse(JSON.parse(item.planParamsJson));
    if (parsed.success && parsed.data.kind === 'strength') {
      return parsed.data.sets;
    }
  } catch {
    return null;
  }
  return null;
}

function planSummary(sets: readonly StrengthSet[], plannedWorking: number | null): string {
  const working = sets.filter((set) => set.setType === 'WORKING');
  if (working.length === 0 && plannedWorking === null) {
    return 'План не задан';
  }
  const first = working[0] ?? null;
  const count = plannedWorking ?? working.length;
  if (!first) {
    return `План: ${count} подх.`;
  }
  const reps =
    first.planMaxReps && first.planMaxReps !== first.planMinReps
      ? `${first.planMinReps ?? '—'}–${first.planMaxReps}`
      : `${first.planMinReps ?? '—'}`;
  const weight =
    first.planWeightKg !== null && first.planWeightKg !== undefined
      ? `${first.planWeightKg} кг`
      : 'Вес не задан';
  return `План: ${count} × ${reps} · ${weight}`;
}

function otherItemSubtitle(view: WorkoutItemWithSets): string {
  if (view.item.loadKind === 'strength') {
    const planned = plannedWorkingFromItem(view.item);
    const confirmed = view.sets.filter(
      (set) => set.setType === 'WORKING' && set.status === 'CONFIRMED',
    ).length;
    if (planned !== null && planned > 0) {
      return `${confirmed} из ${planned} подходов`;
    }
    return confirmed > 0 ? `Подтверждено: ${confirmed}` : 'Подходы не начаты';
  }

  try {
    const parsed = planLoadParamsSchema.safeParse(JSON.parse(view.item.planParamsJson));
    if (parsed.success && parsed.data.kind === 'swimming') {
      return `${parsed.data.distanceMeters} м`;
    }
    if (parsed.success && parsed.data.kind === 'bike') {
      const minutes = Math.round(parsed.data.durationSeconds / 60);
      return `${minutes} мин · уровень ${parsed.data.resistanceLevel}`;
    }
  } catch {
    // ignore
  }
  return 'План не задан';
}

function completionAlertMessage(summary: {
  completedItems: number;
  partialItems: number;
  remainingItems: number;
  confirmedResults: number;
}): string {
  return [
    `Выполнено упражнений: ${summary.completedItems}`,
    `Частично выполнено: ${summary.partialItems}`,
    `Осталось: ${summary.remainingItems}`,
    `Подтверждено подходов: ${summary.confirmedResults}`,
    '',
    'Незавершённые упражнения и подходы не будут записаны как выполненные.',
  ].join('\n');
}

export default function ActiveWorkoutScreen() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const sessionId = oneParam(params.sessionId);

  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [items, setItems] = useState<WorkoutItemWithSets[]>([]);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [confirmedCount, setConfirmedCount] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [restView, setRestView] = useState<RestTimerView | null>(null);
  const [previousByItem, setPreviousByItem] = useState<
    Record<string, PreviousComparableResult | null>
  >({});
  const [pendingOpenSetId, setPendingOpenSetId] = useState<string | null>(null);
  const [completedExpanded, setCompletedExpanded] = useState(false);
  const settings = useAppStore((state) => state.settings);

  const reload = useCallback(async () => {
    if (!sessionId) {
      setSession(null);
      return;
    }
    const next = await getWorkoutSession(db, sessionId);
    setSession(next);
    if (!next) {
      setItems([]);
      setConfirmedCount(0);
      setActiveItemId(null);
      return;
    }
    const rowItems = await listWorkoutItemsBySession(db, next.id);
    const views: WorkoutItemWithSets[] = [];
    for (const item of rowItems) {
      const sets =
        item.loadKind === 'strength' ? await listStrengthSetsByWorkoutItem(db, item.id) : [];
      views.push({ item, sets });
    }
    setItems(views);
    setConfirmedCount(await countConfirmedResults(db, next.id));

    const preferred = await getActiveWorkoutItemPreference(db, next.id);
    const resolved = resolveActiveWorkoutItemId(views, preferred);
    setActiveItemId(resolved);

    const timerView = await getRestTimerViewForSession(db, next.id);
    setRestView(timerView);
    if (timerView?.isExpired) {
      await signalRestTimerCompleted(await getAppSettings(db));
    }
  }, [db, sessionId]);

  useFocusEffect(
    useCallback(() => {
      void reload().catch((error: unknown) => {
        logWorkoutDiagnostic(error, 'reload');
        setMessage(toUserFacingWorkoutError(error));
      });
    }, [reload]),
  );

  const isOpen = session?.status === 'IN_PROGRESS' || session?.status === 'PAUSED';

  useEffect(() => {
    if (!settings.keepAwakeDuringWorkout || !isOpen) {
      void deactivateKeepAwake('fitmind-workout');
      return;
    }
    void activateKeepAwakeAsync('fitmind-workout');
    return () => {
      void deactivateKeepAwake('fitmind-workout');
    };
  }, [settings.keepAwakeDuringWorkout, isOpen]);

  useEffect(() => {
    if (!isOpen || !session) {
      return;
    }
    const timer = setInterval(() => {
      void getRestTimerViewForSession(db, session.id).then((view) => {
        setRestView(view);
        if (view?.isExpired) {
          void signalRestTimerCompleted(settings);
        }
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [db, isOpen, session, settings]);

  useEffect(() => {
    if (!session || !isOpen) {
      return;
    }
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [session, isOpen]);

  const durationSeconds = useMemo(() => {
    if (!session) {
      return 0;
    }
    if (isOpen) {
      const endedAt = new Date(nowMs).toISOString();
      return computeActiveDurationSeconds({
        startedAt: session.startedAt,
        endedAt,
        pauseDurationSeconds: session.pauseDurationSeconds,
      });
    }
    return session.durationSeconds ?? 0;
  }, [session, isOpen, nowMs]);

  const durationLabel = formatDurationHms(durationSeconds);

  const partitions = useMemo(
    () => partitionSessionExercises(items, activeItemId),
    [items, activeItemId],
  );
  const activeView = partitions.active;
  const remainingViews = useMemo(
    () => [...partitions.paused, ...partitions.notStarted],
    [partitions.paused, partitions.notStarted],
  );

  useEffect(() => {
    if (!session || !activeView || activeView.item.loadKind !== 'strength') {
      return;
    }
    if (!settings.suggestPreviousResultsEnabled) {
      return;
    }
    const mode = weightModeFromSets(activeView.sets);
    const template = activeView.sets[0] ?? null;
    const itemId = activeView.item.id;
    let cancelled = false;
    void findPreviousComparableResult(db, {
      currentSessionId: session.id,
      exerciseId: activeView.item.exerciseId,
      equipmentId: activeView.item.equipmentId,
      weightAccountingMode: mode,
      implementCount: template?.implementCount ?? null,
      side: template?.side ?? null,
    })
      .then((result) => {
        if (!cancelled) {
          setPreviousByItem((prev) => ({ ...prev, [itemId]: result }));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreviousByItem((prev) => ({ ...prev, [itemId]: null }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeView, db, session, settings.suggestPreviousResultsEnabled]);

  const completedFully = countFullyCompletedExercises(items);

  const canReopenToday =
    session !== null &&
    !isOpen &&
    isReopenableWorkoutSessionStatus(session.status) &&
    session.localDate === toLocalDateString();

  const addExerciseHref = session
    ? appHref(`/workout/add-exercise?sessionId=${session.id}`)
    : null;

  async function runAction(
    action: () => Promise<void>,
    fallback: 'delete_set' | 'save_set' | 'generic' = 'generic',
  ) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      await reload();
    } catch (error) {
      logWorkoutDiagnostic(error, fallback);
      setMessage(toUserFacingWorkoutError(error, fallback));
      try {
        await reload();
      } catch (reloadError) {
        logWorkoutDiagnostic(reloadError, 'reload-after-error');
      }
    } finally {
      setBusy(false);
    }
  }

  async function selectItem(itemId: string) {
    if (!session || itemId === activeItemId) {
      return;
    }
    setActiveItemId(itemId);
    setPendingOpenSetId(null);
    try {
      await setActiveWorkoutItemPreference(db, session.id, itemId);
    } catch (error) {
      logWorkoutDiagnostic(error, 'select-item');
      setMessage(toUserFacingWorkoutError(error));
    }
  }

  async function saveSet(input: {
    set: StrengthSet;
    weightKg: number | null;
    reps: number;
    rirSelection?: RirSelection;
    isCorrection: boolean;
  }) {
    if (input.isCorrection) {
      await editConfirmedStrengthSet(db, {
        strengthSetId: input.set.id,
        actualWeightKg: input.weightKg,
        actualReps: input.reps,
        rirSelection: input.rirSelection,
      });
      return;
    }
    const result = await confirmStrengthSet(db, {
      strengthSetId: input.set.id,
      actualWeightKg: input.weightKg,
      actualReps: input.reps,
      rirSelection: input.rirSelection,
    });
    if (result.restTimerStarted && result.set.performedAt) {
      const ends = await getRestTimerViewForSession(db, sessionId!);
      if (ends?.timer.endsAt) {
        await scheduleRestTimerNotification({
          endsAtIso: ends.timer.endsAt,
          settings: await getAppSettings(db),
        });
      }
    }
  }

  async function finishActiveExercise() {
    if (!activeView || !session) {
      return;
    }
    const finished = await completeWorkoutItem(db, activeView.item.id);
    const nextId = suggestNextIncompleteItemId(items, finished.id);
    if (nextId) {
      await setActiveWorkoutItemPreference(db, session.id, nextId);
      setActiveItemId(nextId);
    } else {
      await clearActiveWorkoutItemPreference(db, session.id);
      setActiveItemId(null);
    }
  }

  function promptReopenSession() {
    if (!session) {
      return;
    }
    Alert.alert(
      'Возобновить тренировку?',
      'Все ранее записанные результаты будут сохранены.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Возобновить',
          onPress: () =>
            void runAction(async () => {
              const result = await reopenWorkoutSession(db, session.id);
              if (result.kind === 'blocked_other_open') {
                Alert.alert(
                  'Есть незавершённая тренировка',
                  'Сначала завершите или продолжите другую тренировку.',
                  [
                    { text: 'Отмена', style: 'cancel' },
                    {
                      text: 'Открыть',
                      onPress: () =>
                        router.push(appHref(`/workout/${result.openSession.id}`)),
                    },
                  ],
                );
              }
            }),
        },
      ],
    );
  }

  function promptFinishSession() {
    if (!session) {
      return;
    }
    void (async () => {
      setBusy(true);
      setMessage(null);
      try {
        const summary = await buildSessionCompletionSummary(db, session.id);
        if (summary.isEmpty) {
          Alert.alert(
            'Завершение недоступно',
            'Нет сохранённых результатов. Добавьте упражнение и подтвердите подход либо аннулируйте запуск.',
            [
              {
                text: 'Добавить упражнение',
                onPress: () => {
                  if (addExerciseHref) {
                    router.push(addExerciseHref);
                  }
                },
              },
              {
                text: 'Аннулировать',
                style: 'destructive',
                onPress: () =>
                  void runAction(async () => {
                    await discardWorkoutSession(db, session.id);
                    router.back();
                  }),
              },
              { text: 'Отмена', style: 'cancel' },
            ],
          );
          return;
        }

        const buttons: {
          text: string;
          style?: 'cancel' | 'destructive' | 'default';
          onPress?: () => void;
        }[] = [{ text: 'Продолжить', style: 'cancel' }];

        if (summary.canCompleteFully) {
          buttons.push({
            text: 'Завершить полностью',
            onPress: () =>
              void runAction(async () => {
                await completeWorkoutSession(db, { sessionId: session.id });
                router.back();
              }),
          });
        }
        if (summary.canCompletePartially) {
          buttons.push({
            text: 'Завершить частично',
            onPress: () =>
              void runAction(async () => {
                await completeWorkoutSession(db, {
                  sessionId: session.id,
                  forcePartial: true,
                });
                router.back();
              }),
          });
        }

        Alert.alert('Завершить тренировку?', completionAlertMessage(summary), buttons);
      } catch (error) {
        logWorkoutDiagnostic(error, 'finish-prompt');
        setMessage(toUserFacingWorkoutError(error));
      } finally {
        setBusy(false);
      }
    })();
  }

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top + 56}>
      <Stack.Screen
        options={{
          title: session?.title ?? 'Тренировка',
          headerRight: () =>
            session && isOpen ? (
              <OverflowMenu
                accessibilityLabel="Меню тренировки"
                items={[
                  ...(session.status === 'IN_PROGRESS'
                    ? [
                        {
                          key: 'pause',
                          title: 'Пауза',
                          onPress: () =>
                            void runAction(async () => {
                              await pauseWorkoutSession(db, session.id);
                            }),
                        },
                      ]
                    : []),
                  ...(session.status === 'PAUSED'
                    ? [
                        {
                          key: 'resume',
                          title: 'Возобновить',
                          onPress: () =>
                            void runAction(async () => {
                              await resumeWorkoutSession(db, session.id);
                            }),
                        },
                      ]
                    : []),
                  {
                    key: 'finish',
                    title: 'Завершить тренировку',
                    onPress: promptFinishSession,
                  },
                  {
                    key: 'discard',
                    title: 'Ошибочный запуск',
                    destructive: true,
                    onPress: () => {
                      Alert.alert(
                        'Аннулировать запуск?',
                        'Только если нет сохранённых результатов.',
                        [
                          { text: 'Отмена', style: 'cancel' },
                          {
                            text: 'Аннулировать',
                            style: 'destructive',
                            onPress: () =>
                              void runAction(async () => {
                                await discardWorkoutSession(db, session.id);
                                router.back();
                              }),
                          },
                        ],
                      );
                    },
                  },
                ]}
              />
            ) : null,
        }}
      />
      {session && isOpen ? (
        <View
          style={[
            styles.timerDock,
            {
              backgroundColor: palette.background,
              borderBottomColor: palette.border,
              paddingHorizontal: 12,
              paddingTop: 8,
              paddingBottom: 8,
            },
          ]}>
          <RestTimerBar
            view={restView}
            defaultSeconds={settings.defaultRestSeconds}
            busy={busy}
            onPause={() =>
              void runAction(async () => {
                await pauseRestTimer(db, session.id);
                await cancelRestTimerNotification();
              })
            }
            onResume={() =>
              void runAction(async () => {
                const timer = await resumeRestTimer(db, session.id);
                if (timer?.endsAt) {
                  await scheduleRestTimerNotification({
                    endsAtIso: timer.endsAt,
                    settings: await getAppSettings(db),
                  });
                }
              })
            }
            onSkip={() =>
              void runAction(async () => {
                await skipRestTimer(db, session.id);
                await cancelRestTimerNotification();
              })
            }
            onAdjust={(deltaMs) =>
              void runAction(async () => {
                const timer = await adjustRestTimer(db, {
                  sessionId: session.id,
                  deltaMs,
                });
                await cancelRestTimerNotification();
                if (timer?.status === 'RUNNING' && timer.endsAt) {
                  await scheduleRestTimerNotification({
                    endsAtIso: timer.endsAt,
                    settings: await getAppSettings(db),
                  });
                }
              })
            }
            onManualStart={() =>
              void runAction(async () => {
                let durationMs: number;
                if (activeView && activeView.item.loadKind === 'strength') {
                  const resolved = await resolveRestForWorkoutItem(db, {
                    session,
                    item: activeView.item,
                    setType: 'WORKING',
                    isLastPlannedWorkingSet: false,
                  });
                  durationMs = Math.max(15, resolved.durationSeconds) * 1000;
                } else {
                  durationMs = await resolveDefaultRestDurationMs(db, null);
                }
                const timer = await startRestTimer(db, {
                  sessionId: session.id,
                  durationMs,
                });
                if (timer.endsAt) {
                  await scheduleRestTimerNotification({
                    endsAtIso: timer.endsAt,
                    settings: await getAppSettings(db),
                  });
                }
              })
            }
          />
        </View>
      ) : null}
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 48) }]}
        keyboardShouldPersistTaps="handled">
        {!session ? (
          <Text style={{ color: palette.textMuted }}>Сессия не найдена.</Text>
        ) : (
          <>
            <View style={styles.headerBlock}>
              <View style={styles.headerTop}>
                <View style={{ flex: 1, gap: 2 }}>
                  {session.planSnapshot.programName ? (
                    <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                      {session.planSnapshot.programName}
                      {session.planSnapshot.planningCycleNumber
                        ? ` · цикл №${session.planSnapshot.planningCycleNumber}`
                        : ''}
                    </Text>
                  ) : (
                    <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                      Свободная тренировка
                    </Text>
                  )}
                  <WorkoutStatusRow
                    status={resolveUserFacingWorkoutStatus({
                      sessionStatus: session.status,
                    })}
                  />
                </View>
                <Text variant="titleLarge" style={{ color: palette.primary }}>
                  {durationLabel}
                </Text>
              </View>
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                Завершено упражнений: {completedFully} из {items.length}
                {confirmedCount > 0 ? ` · подходов: ${confirmedCount}` : ''}
              </Text>
              <View
                style={[
                  styles.progressTrack,
                  { backgroundColor: palette.border },
                ]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: '#22C55E',
                      width: `${items.length === 0 ? 0 : Math.round((completedFully / items.length) * 100)}%`,
                    },
                  ]}
                />
              </View>
            </View>

            {message ? (
              <Text variant="bodyMedium" style={{ color: palette.error }}>
                {message}
              </Text>
            ) : null}

            {activeView ? (
              <ActiveExerciseCard
                view={activeView}
                isOpenSession={Boolean(isOpen)}
                busy={busy}
                palette={palette}
                weightStepKg={1}
                previous={
                  settings.suggestPreviousResultsEnabled
                    ? (previousByItem[activeView.item.id] ?? null)
                    : null
                }
                pendingOpenSetId={pendingOpenSetId}
                onPendingOpenConsumed={() => setPendingOpenSetId(null)}
                onSaveSet={(input) =>
                  void runAction(async () => {
                    await saveSet(input);
                  }, 'save_set')
                }
                onCompleteExercise={() =>
                  void runAction(async () => {
                    await finishActiveExercise();
                  })
                }
                onAddWorkingSet={() =>
                  void runAction(async () => {
                    const created = await addWorkingSetToItem(db, activeView.item.id);
                    setPendingOpenSetId(created.id);
                  }, 'save_set')
                }
                onAddWarmup={() =>
                  void runAction(async () => {
                    const created = await addStrengthSetToItem(db, {
                      workoutItemId: activeView.item.id,
                      setType: 'WARMUP',
                    });
                    setPendingOpenSetId(created.id);
                  }, 'save_set')
                }
                onUnconfirm={(setId) =>
                  void runAction(async () => {
                    await unconfirmStrengthSet(db, setId);
                  }, 'save_set')
                }
                onDeleteSet={(setId) =>
                  void runAction(async () => {
                    await removeStrengthSet(db, setId);
                  }, 'delete_set')
                }
                onChangeWeightMode={(mode) =>
                  void runAction(async () => {
                    await setWeightAccountingModeForItem(db, {
                      workoutItemId: activeView.item.id,
                      weightAccountingMode: mode,
                    });
                  }, 'save_set')
                }
                onSkipExercise={() =>
                  void runAction(async () => {
                    await skipWorkoutItem(db, { workoutItemId: activeView.item.id });
                    const nextId = suggestNextIncompleteItemId(items, activeView.item.id);
                    if (nextId && session) {
                      await setActiveWorkoutItemPreference(db, session.id, nextId);
                      setActiveItemId(nextId);
                    }
                  })
                }
                onSessionRestOverride={(policy) =>
                  void runAction(async () => {
                    await setSessionRestOverrideForItem(db, {
                      workoutItemId: activeView.item.id,
                      policy,
                    });
                  })
                }
                onResumeExercise={() =>
                  void runAction(async () => {
                    await resumeWorkoutItem(db, activeView.item.id);
                    setActiveItemId(activeView.item.id);
                  })
                }
              />
            ) : items.length === 0 ? (
              <View
                style={[
                  styles.emptyState,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}>
                <Text variant="titleMedium" style={{ color: palette.text }}>
                  Упражнений пока нет
                </Text>
                <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                  Добавьте упражнение из справочника, чтобы записать подходы, вес и повторения.
                </Text>
                {isOpen && addExerciseHref ? (
                  <Button
                    mode="contained"
                    disabled={busy}
                    onPress={() => router.push(addExerciseHref)}>
                    Добавить упражнение
                  </Button>
                ) : null}
              </View>
            ) : remainingViews.length === 0 ? (
              <View
                style={[
                  styles.emptyState,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}>
                <Text variant="titleMedium" style={{ color: palette.text }}>
                  Все упражнения обработаны
                </Text>
                <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                  Можно добавить упражнение, открыть завершённые или завершить тренировку.
                </Text>
                {partitions.hidden.length > 0 && !completedExpanded ? (
                  <Button mode="outlined" onPress={() => setCompletedExpanded(true)}>
                    Показать завершённые
                  </Button>
                ) : null}
              </View>
            ) : null}

            {remainingViews.length > 0 ? (
              <View style={styles.listBlock}>
                <View style={styles.sectionHeader}>
                  <Text variant="titleMedium" style={{ color: palette.text }}>
                    Остальные упражнения
                  </Text>
                  <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                    {remainingViews.length}
                  </Text>
                </View>
                {remainingViews.map((view) => (
                  <SessionExercisePreviewCard
                    key={view.item.id}
                    title={view.item.exerciseNameSnapshot}
                    subtitle={otherItemSubtitle(view)}
                    status={resolveUserFacingExerciseStatus({
                      item: view.item,
                      sets: view.sets,
                      isActive: false,
                    })}
                    onPress={() => void selectItem(view.item.id)}
                  />
                ))}
              </View>
            ) : null}

            {partitions.hidden.length > 0 ? (
              <View style={styles.listBlock}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: completedExpanded }}
                  onPress={() => setCompletedExpanded((value) => !value)}
                  style={styles.completedHeader}>
                  <MaterialCommunityIcons
                    name="check-circle-outline"
                    size={18}
                    color="#22C55E"
                  />
                  <Text variant="titleSmall" style={{ color: palette.text, flex: 1 }}>
                    {`Завершённые упражнения · ${partitions.hidden.length}`}
                  </Text>
                  <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                    {completedExpanded ? 'свернуть' : 'показать'}
                  </Text>
                </Pressable>
                {completedExpanded
                  ? partitions.hidden.map((view) => (
                      <SessionExercisePreviewCard
                        key={view.item.id}
                        title={view.item.exerciseNameSnapshot}
                        subtitle={otherItemSubtitle(view)}
                        status={resolveUserFacingExerciseStatus({
                          item: view.item,
                          sets: view.sets,
                          isActive: false,
                        })}
                        onPress={() => void selectItem(view.item.id)}
                      />
                    ))
                  : null}
              </View>
            ) : null}

            <View style={styles.footerActions}>
              {isOpen && addExerciseHref ? (
                <Button
                  mode="outlined"
                  disabled={busy}
                  onPress={() => router.push(addExerciseHref)}>
                  Добавить упражнение
                </Button>
              ) : null}
              {!isOpen ? (
                <>
                  {canReopenToday ? (
                    <Button mode="contained" disabled={busy} onPress={promptReopenSession}>
                      Возобновить тренировку
                    </Button>
                  ) : null}
                  <Button mode="outlined" onPress={() => router.back()}>
                    Назад
                  </Button>
                </>
              ) : (
                <Button mode="contained" disabled={busy} onPress={promptFinishSession}>
                  Завершить тренировку
                </Button>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ActiveExerciseCard(props: {
  view: WorkoutItemWithSets;
  isOpenSession: boolean;
  busy: boolean;
  palette: ReturnType<typeof useResolvedTheme>['palette'];
  weightStepKg: number;
  previous: PreviousComparableResult | null;
  pendingOpenSetId: string | null;
  onPendingOpenConsumed: () => void;
  onSaveSet: (input: {
    set: StrengthSet;
    weightKg: number | null;
    reps: number;
    rirSelection?: RirSelection;
    isCorrection: boolean;
  }) => void;
  onCompleteExercise: () => void;
  onAddWorkingSet: () => void;
  onAddWarmup: () => void;
  onUnconfirm: (setId: string) => void;
  onDeleteSet: (setId: string) => void;
  onChangeWeightMode: (mode: WeightAccountingMode) => void;
  onSkipExercise: () => void;
  onSessionRestOverride: (policy: RestPolicy | null) => void;
  onResumeExercise: () => void;
}) {
  const {
    view,
    isOpenSession,
    busy,
    palette,
    weightStepKg,
    previous,
    pendingOpenSetId,
    onPendingOpenConsumed,
    onSaveSet,
    onCompleteExercise,
    onAddWorkingSet,
    onAddWarmup,
    onUnconfirm,
    onDeleteSet,
    onChangeWeightMode,
    onSkipExercise,
    onSessionRestOverride,
    onResumeExercise,
  } = props;
  const { item, sets } = view;
  const equipmentName = equipmentNameFromItem(item);
  const weightMode = weightModeFromSets(sets);
  const plannedWorking = plannedWorkingFromItem(item);
  const needsResume =
    item.status === 'COMPLETED' ||
    item.status === 'PARTIAL' ||
    item.status === 'SKIPPED';
  const canEdit = isOpenSession && item.status !== 'REPLACED';
  /** Добавление подходов / завершение — только в рабочем статусе. */
  const canRun =
    isOpenSession &&
    (item.status === 'NOT_STARTED' || item.status === 'IN_PROGRESS');
  const displayStatus = resolveUserFacingExerciseStatus({
    item,
    sets,
    isActive: item.status === 'NOT_STARTED' || item.status === 'IN_PROGRESS',
  });
  const accentColor = EXERCISE_STATUS_COLOR[displayStatus];
  const volume = computeStrengthVolume(sets);
  const sessionRest = readSessionRestOverride(item);

  function promptSessionRest() {
    Alert.alert(
      'Отдых на эту тренировку',
      'Меняет только последующие запуски таймера для этого упражнения. Программа и общие настройки не меняются.',
      [
        {
          text: 'Сбросить (наследование)',
          onPress: () => onSessionRestOverride(null),
        },
        {
          text: 'Рабочий 60 с',
          onPress: () =>
            onSessionRestOverride({
              autoStartRestTimer: sessionRest?.autoStartRestTimer ?? null,
              workingRestSeconds: 60,
              warmupRestSeconds: sessionRest?.warmupRestSeconds ?? null,
            }),
        },
        {
          text: 'Рабочий 90 с',
          onPress: () =>
            onSessionRestOverride({
              autoStartRestTimer: sessionRest?.autoStartRestTimer ?? null,
              workingRestSeconds: 90,
              warmupRestSeconds: sessionRest?.warmupRestSeconds ?? null,
            }),
        },
        {
          text: 'Рабочий 120 с',
          onPress: () =>
            onSessionRestOverride({
              autoStartRestTimer: sessionRest?.autoStartRestTimer ?? null,
              workingRestSeconds: 120,
              warmupRestSeconds: sessionRest?.warmupRestSeconds ?? null,
            }),
        },
        { text: 'Отмена', style: 'cancel' },
      ],
    );
  }

  return (
    <View
      style={[
        styles.activeCard,
        { backgroundColor: palette.card, borderColor: accentColor },
      ]}>
      <View style={[styles.activeStrip, { backgroundColor: accentColor }]} />
      <View style={styles.activeBody}>
        <View style={styles.activeHeader}>
          <MaterialCommunityIcons
            name={EXERCISE_STATUS_ICON[displayStatus] as keyof typeof MaterialCommunityIcons.glyphMap}
            size={18}
            color={accentColor}
          />
          <Text variant="labelLarge" style={{ color: accentColor, flex: 1 }}>
            {displayStatus === 'ACTIVE'
              ? 'Активное упражнение'
              : EXERCISE_STATUS_LABEL[displayStatus]}
          </Text>
          {canRun ? (
            <OverflowMenu
              accessibilityLabel="Действия упражнения"
              items={[
                {
                  key: 'volume',
                  title:
                    volume.totalVolumeKg !== null
                      ? `Объём: ${Math.round(volume.totalVolumeKg)} кг`
                      : 'Объём: —',
                  onPress: () => {
                    Alert.alert(
                      'Силовой объём',
                      volume.totalVolumeKg !== null
                        ? `Рабочий: ${Math.round(volume.workingVolumeKg ?? 0)} кг\nРазминочный: ${Math.round(volume.warmupVolumeKg ?? 0)} кг`
                        : volume.hasUnsupportedVolume
                          ? 'Часть подходов без расчётного тоннажа. Уточните способ учёта веса.'
                          : 'Недостаточно данных для расчёта объёма.',
                    );
                  },
                },
                {
                  key: 'rest',
                  title: sessionRest?.workingRestSeconds
                    ? `Отдых сессии: ${sessionRest.workingRestSeconds} с`
                    : 'Отдых на эту тренировку',
                  onPress: promptSessionRest,
                },
                {
                  key: 'skip',
                  title: 'Пропустить упражнение',
                  onPress: onSkipExercise,
                },
              ]}
            />
          ) : null}
        </View>

        <Text variant="titleLarge" style={{ color: palette.text }}>
          {item.exerciseNameSnapshot}
        </Text>
        {equipmentName ? (
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            {equipmentName}
          </Text>
        ) : null}
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          {planSummary(sets, plannedWorking)}
        </Text>
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          {previous
            ? `Предыдущий: ${previous.displayDate} · ${previous.summaryLabel}`
            : 'Нет предыдущих результатов'}
        </Text>

        {needsResume && isOpenSession ? (
          <Button mode="contained" disabled={busy} onPress={onResumeExercise}>
            Продолжить упражнение
          </Button>
        ) : null}

        {item.loadKind === 'strength' ? (
          <StrengthSetsPanel
            sets={sets}
            plannedWorking={plannedWorking}
            weightStepKg={weightStepKg}
            weightMode={weightMode}
            canEdit={canEdit}
            allowRunActions={canRun}
            busy={busy}
            pendingOpenSetId={canRun ? pendingOpenSetId : null}
            onPendingOpenConsumed={onPendingOpenConsumed}
            onConfirm={onSaveSet}
            onAddWorking={onAddWorkingSet}
            onAddWarmup={onAddWarmup}
            onUnconfirm={onUnconfirm}
            onDelete={onDeleteSet}
            onChangeWeightMode={onChangeWeightMode}
            onCompleteExercise={onCompleteExercise}
          />
        ) : (
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            Регистрация кардио будет доступна в следующем этапе.
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 12 },
  headerBlock: { gap: 6 },
  headerTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  progressTrack: { height: 4, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 4 },
  emptyState: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 10 },
  activeCard: {
    borderWidth: 2,
    borderRadius: 12,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  activeStrip: { width: 4 },
  activeBody: { flex: 1, gap: 8, padding: 14 },
  activeHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  listBlock: { gap: 8 },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  completedHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    minHeight: 44,
  },
  footerActions: { gap: 8, marginTop: 4 },
  timerDock: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
