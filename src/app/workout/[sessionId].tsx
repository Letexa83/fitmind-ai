import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, IconButton, Text, TextInput } from 'react-native-paper';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { listStrengthSetsByWorkoutItem } from '@/database/repositories/strength-sets-repository';
import { listWorkoutItemsBySession } from '@/database/repositories/workout-items-repository';
import {
  countConfirmedResults,
  getWorkoutSession,
} from '@/database/repositories/workout-sessions-repository';
import { WorkoutStatusRow } from '@/components/workout-status-row';
import {
  WEIGHT_ACCOUNTING_MODE_LABEL,
  WORKOUT_ITEM_STATUS_LABEL,
  type WeightAccountingMode,
} from '@/domain/workout/constants';
import type { StrengthSet, WorkoutItem, WorkoutSession } from '@/domain/workout/schemas';
import {
  computeActiveDurationSeconds,
  isReopenableWorkoutSessionStatus,
} from '@/domain/workout/lifecycle';
import {
  getActiveWorkoutItemPreference,
  setActiveWorkoutItemPreference,
} from '@/features/workout/active-item-preference';
import { addWorkingSetToItem } from '@/features/workout/add-exercise-to-session';
import { completeWorkoutItem } from '@/features/workout/complete-workout-item';
import { completeWorkoutSession } from '@/features/workout/complete-session';
import { confirmStrengthSet } from '@/features/workout/confirm-strength-set';
import { discardWorkoutSession } from '@/features/workout/discard-session';
import { pauseWorkoutSession, resumeWorkoutSession } from '@/features/workout/pause-resume-session';
import { reopenWorkoutSession } from '@/features/workout/reopen-session';
import {
  countItemSetProgress,
  resolveActiveWorkoutItemId,
  suggestNextIncompleteItemId,
  type WorkoutItemWithSets,
} from '@/features/workout/resolve-active-item';
import { resolveUserFacingWorkoutStatus } from '@/features/workout/resolve-user-facing-status';
import { buildSessionCompletionSummary } from '@/features/workout/session-completion-summary';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { toLocalDateString } from '@/utils/datetime';
import { formatDisplayDateTimeFromIso } from '@/utils/display-date';
import { errorMessage } from '@/utils/error-message';
import { formatDurationHms } from '@/utils/format-duration';
import { appHref, oneParam } from '@/utils/route-params';

type DraftFields = {
  weight: string;
  reps: string;
};

function equipmentNameFromItem(item: WorkoutItem): string | null {
  if (!item.equipmentSnapshotJson) {
    return null;
  }
  try {
    const parsed = JSON.parse(item.equipmentSnapshotJson) as { name?: string; unavailable?: boolean };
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

function planSummary(sets: readonly StrengthSet[]): string {
  const working = sets.filter((set) => set.setType === 'WORKING');
  if (working.length === 0) {
    return 'План не задан';
  }
  const first = working[0]!;
  const reps =
    first.planMaxReps && first.planMaxReps !== first.planMinReps
      ? `${first.planMinReps ?? '—'}–${first.planMaxReps}`
      : `${first.planMinReps ?? '—'}`;
  return `${working.length} подх. · ${first.planWeightKg ?? '—'} кг · ${reps} повт.`;
}

function formatSetProgressLabel(progress: { confirmed: number; planned: number }): string {
  if (progress.planned > 0) {
    return `${progress.confirmed}/${progress.planned}`;
  }
  return String(progress.confirmed);
}

function completionAlertMessage(summary: {
  completedItems: number;
  partialItems: number;
  remainingItems: number;
  confirmedResults: number;
}): string {
  const lines = [
    `Выполнено упражнений: ${summary.completedItems}`,
    `Частично выполнено: ${summary.partialItems}`,
    `Осталось: ${summary.remainingItems}`,
    `Подтверждено подходов: ${summary.confirmedResults}`,
    '',
    'Незавершённые упражнения и подходы не будут записаны как выполненные.',
  ];
  return lines.join('\n');
}

export default function ActiveWorkoutScreen() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const sessionId = oneParam(params.sessionId);

  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [items, setItems] = useState<WorkoutItemWithSets[]>([]);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [confirmedCount, setConfirmedCount] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, DraftFields>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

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
  }, [db, sessionId]);

  useFocusEffect(
    useCallback(() => {
      void reload().catch((error: unknown) => setMessage(errorMessage(error)));
    }, [reload]),
  );

  const isOpen = session?.status === 'IN_PROGRESS' || session?.status === 'PAUSED';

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

  const activeView = useMemo(
    () => items.find((view) => view.item.id === activeItemId) ?? null,
    [items, activeItemId],
  );
  const otherViews = useMemo(
    () => items.filter((view) => view.item.id !== activeItemId),
    [items, activeItemId],
  );

  const completedItems = items.filter(
    (view) => view.item.status === 'COMPLETED' || view.item.status === 'PARTIAL',
  ).length;

  const canReopenToday =
    session !== null &&
    !isOpen &&
    isReopenableWorkoutSessionStatus(session.status) &&
    session.localDate === toLocalDateString();

  const addExerciseHref = session
    ? appHref(`/workout/add-exercise?sessionId=${session.id}`)
    : null;

  async function runAction(action: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      await reload();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function selectItem(itemId: string) {
    if (!session || itemId === activeItemId) {
      return;
    }
    setActiveItemId(itemId);
    try {
      await setActiveWorkoutItemPreference(db, session.id, itemId);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  function draftFor(set: StrengthSet): DraftFields {
    if (drafts[set.id]) {
      return drafts[set.id]!;
    }
    const weight =
      set.actualWeightKg !== null && set.actualWeightKg !== undefined
        ? String(set.actualWeightKg)
        : set.weightOrigin === 'ABSENT'
          ? ''
          : set.planWeightKg !== null && set.planWeightKg !== undefined
            ? String(set.planWeightKg)
            : '';
    const reps =
      set.actualReps !== null && set.actualReps !== undefined
        ? String(set.actualReps)
        : set.repsOrigin === 'ABSENT'
          ? ''
          : set.planMinReps !== null && set.planMinReps !== undefined
            ? String(set.planMinReps)
            : '';
    return { weight, reps };
  }

  function updateDraft(setId: string, patch: Partial<DraftFields>) {
    setDrafts((prev) => {
      const current = prev[setId] ?? { weight: '', reps: '' };
      return { ...prev, [setId]: { ...current, ...patch } };
    });
  }

  async function confirmSet(set: StrengthSet) {
    const draft = draftFor(set);
    const weightRaw = draft.weight.trim().replace(',', '.');
    const repsRaw = draft.reps.trim().replace(',', '.');
    const weight = weightRaw.length === 0 ? null : Number.parseFloat(weightRaw);
    const reps = Number.parseInt(repsRaw, 10);
    if (weightRaw.length > 0 && !Number.isFinite(weight)) {
      throw new Error('Укажите корректный вес в килограммах.');
    }
    if (!Number.isFinite(reps) || reps < 0) {
      throw new Error('Укажите количество повторений.');
    }
    await confirmStrengthSet(db, {
      strengthSetId: set.id,
      actualWeightKg: weight,
      actualReps: reps,
    });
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

        Alert.alert(
          'Завершить тренировку?',
          completionAlertMessage(summary),
          buttons,
        );
      } catch (error) {
        setMessage(errorMessage(error));
      } finally {
        setBusy(false);
      }
    })();
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ title: 'Тренировка' }} />
      <ScrollView contentContainerStyle={styles.content}>
        {!session ? (
          <Text style={{ color: palette.textMuted }}>Сессия не найдена.</Text>
        ) : (
          <>
            <View style={styles.headerBlock}>
              <Text variant="headlineSmall" style={{ color: palette.text }}>
                {session.title}
              </Text>
              {session.planSnapshot.programName ? (
                <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                  {session.planSnapshot.programName}
                  {session.planSnapshot.planningCycleNumber
                    ? ` · цикл ${session.planSnapshot.planningCycleNumber}`
                    : ''}
                </Text>
              ) : null}
              <WorkoutStatusRow
                status={resolveUserFacingWorkoutStatus({ sessionStatus: session.status })}
              />
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                Старт {formatDisplayDateTimeFromIso(session.startedAt)}
              </Text>
            </View>

            <View style={[styles.metaCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text variant="labelLarge" style={{ color: palette.textMuted }}>
                Продолжительность
              </Text>
              <Text variant="headlineSmall" style={{ color: palette.text }}>
                {durationLabel}
              </Text>
              <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
                Прогресс: {completedItems} из {items.length} упр. · подтверждено подходов:{' '}
                {confirmedCount}
              </Text>
            </View>

            {message ? (
              <Text variant="bodyMedium" style={{ color: palette.error }}>
                {message}
              </Text>
            ) : null}

            {activeView ? (
              <ActiveExerciseCard
                view={activeView}
                isOpenSession={isOpen}
                busy={busy}
                palette={palette}
                draftFor={draftFor}
                updateDraft={updateDraft}
                onConfirm={(set) => void runAction(async () => confirmSet(set))}
                onCompleteExercise={() =>
                  void runAction(async () => {
                    await finishActiveExercise();
                  })
                }
                onAddWorkingSet={() =>
                  void runAction(async () => {
                    await addWorkingSetToItem(db, activeView.item.id);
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
            ) : null}

            {otherViews.length > 0 ? (
              <View style={styles.listBlock}>
                <Text variant="titleMedium" style={{ color: palette.text }}>
                  Остальные упражнения
                </Text>
                {otherViews.map((view) => {
                  const progress = countItemSetProgress(view.sets);
                  return (
                    <Pressable
                      key={view.item.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Открыть ${view.item.exerciseNameSnapshot}`}
                      onPress={() => void selectItem(view.item.id)}
                      style={[
                        styles.compactCard,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}>
                      <View style={styles.compactText}>
                        <Text variant="titleSmall" style={{ color: palette.text }}>
                          {view.item.exerciseNameSnapshot}
                        </Text>
                        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                          {WORKOUT_ITEM_STATUS_LABEL[view.item.status]} · подходы{' '}
                          {formatSetProgressLabel(progress)}
                        </Text>
                      </View>
                      <Text variant="titleMedium" style={{ color: palette.primary }}>
                        ›
                      </Text>
                    </Pressable>
                  );
                })}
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
              {session.status === 'IN_PROGRESS' ? (
                <Button
                  mode="outlined"
                  disabled={busy}
                  onPress={() =>
                    void runAction(async () => {
                      await pauseWorkoutSession(db, session.id);
                    })
                  }>
                  Пауза
                </Button>
              ) : null}
              {session.status === 'PAUSED' ? (
                <Button
                  mode="contained"
                  disabled={busy}
                  onPress={() =>
                    void runAction(async () => {
                      await resumeWorkoutSession(db, session.id);
                    })
                  }>
                  Возобновить
                </Button>
              ) : null}
              {isOpen ? (
                <>
                  <Button mode="contained" disabled={busy} onPress={promptFinishSession}>
                    Завершить тренировку
                  </Button>
                  <Button
                    mode="text"
                    textColor={palette.error}
                    disabled={busy}
                    onPress={() => {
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
                    }}>
                    Ошибочный запуск
                  </Button>
                </>
              ) : (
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
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function ActiveExerciseCard(props: {
  view: WorkoutItemWithSets;
  isOpenSession: boolean;
  busy: boolean;
  palette: ReturnType<typeof useResolvedTheme>['palette'];
  draftFor: (set: StrengthSet) => DraftFields;
  updateDraft: (setId: string, patch: Partial<DraftFields>) => void;
  onConfirm: (set: StrengthSet) => void;
  onCompleteExercise: () => void;
  onAddWorkingSet: () => void;
}) {
  const {
    view,
    isOpenSession,
    busy,
    palette,
    draftFor,
    updateDraft,
    onConfirm,
    onCompleteExercise,
    onAddWorkingSet,
  } = props;
  const { item, sets } = view;
  const equipmentName = equipmentNameFromItem(item);
  const weightMode = weightModeFromSets(sets);
  const weightHint = WEIGHT_ACCOUNTING_MODE_LABEL[weightMode];
  const progress = countItemSetProgress(sets);
  const nextSet = sets.find((set) => set.status !== 'CONFIRMED') ?? null;
  const canEdit = isOpenSession && item.status !== 'SKIPPED' && item.status !== 'REPLACED';
  const progressLabel = formatSetProgressLabel(progress);

  return (
    <View style={[styles.activeCard, { backgroundColor: palette.card, borderColor: palette.primary }]}>
      <Text variant="labelLarge" style={{ color: palette.primary }}>
        Активное упражнение
      </Text>
      <Text variant="titleLarge" style={{ color: palette.text }}>
        {item.exerciseNameSnapshot}
      </Text>
      {equipmentName ? (
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Оборудование: {equipmentName}
        </Text>
      ) : null}
      <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
        Способ учёта веса: {weightHint}
      </Text>
      <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
        План: {planSummary(sets)}
      </Text>
      <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
        Статус: {WORKOUT_ITEM_STATUS_LABEL[item.status]} ·{' '}
        {progress.planned > 0 ? `${progressLabel} подх.` : `подтверждено ${progressLabel}`}
      </Text>

      <View style={styles.tableHeader}>
        <Text style={[styles.colIndex, { color: palette.textMuted }]}>Подход</Text>
        <Text style={[styles.colWeight, { color: palette.textMuted }]}>Вес, кг</Text>
        <Text style={[styles.colReps, { color: palette.textMuted }]}>Повторы</Text>
        <Text style={[styles.colDone, { color: palette.textMuted }]}>Готово</Text>
      </View>

      {sets.map((set) => {
        const confirmed = set.status === 'CONFIRMED';
        const draft = draftFor(set);
        const isCurrent = nextSet?.id === set.id;
        return (
          <View
            key={set.id}
            style={[
              styles.tableRow,
              isCurrent && canEdit && !confirmed
                ? { backgroundColor: palette.background, borderRadius: 8 }
                : null,
            ]}>
            <Text style={[styles.colIndex, { color: palette.text }]}>
              {set.setIndex}
              {set.setType === 'WARMUP' ? ' р' : ''}
            </Text>
            {confirmed || !canEdit || !isCurrent ? (
              <>
                <Text style={[styles.colWeight, { color: confirmed ? palette.success : palette.text }]}>
                  {confirmed
                    ? (set.actualWeightKg ?? '—')
                    : set.weightOrigin === 'FROM_PLAN' || set.weightOrigin === 'FROM_PREVIOUS'
                      ? `${set.actualWeightKg ?? set.planWeightKg ?? '—'}*`
                      : (set.actualWeightKg ?? set.planWeightKg ?? '—')}
                </Text>
                <Text style={[styles.colReps, { color: confirmed ? palette.success : palette.text }]}>
                  {confirmed
                    ? (set.actualReps ?? '—')
                    : set.repsOrigin === 'FROM_PLAN' || set.repsOrigin === 'FROM_PREVIOUS'
                      ? `${set.actualReps ?? set.planMinReps ?? '—'}*`
                      : (set.actualReps ?? set.planMinReps ?? '—')}
                </Text>
                <Text style={[styles.colDone, { color: confirmed ? palette.success : palette.textMuted }]}>
                  {confirmed ? '✓' : '—'}
                </Text>
              </>
            ) : (
              <>
                <View style={styles.colWeight}>
                  <TextInput
                    mode="outlined"
                    dense
                    label="Вес, кг"
                    keyboardType="decimal-pad"
                    value={draft.weight}
                    onChangeText={(value) => updateDraft(set.id, { weight: value })}
                    style={styles.input}
                    accessibilityLabel={`Вес подхода ${set.setIndex}, килограммы`}
                  />
                  <Text variant="labelSmall" style={{ color: palette.textMuted }}>
                    {weightHint}
                    {set.weightOrigin === 'FROM_PLAN' ? ' · из плана' : ''}
                  </Text>
                </View>
                <View style={styles.colReps}>
                  <TextInput
                    mode="outlined"
                    dense
                    label="Повторения"
                    keyboardType="number-pad"
                    value={draft.reps}
                    onChangeText={(value) => updateDraft(set.id, { reps: value })}
                    style={styles.input}
                    accessibilityLabel={`Повторения подхода ${set.setIndex}`}
                  />
                </View>
                <View style={styles.colDone}>
                  <IconButton
                    icon="check"
                    mode="contained"
                    containerColor={palette.primary}
                    iconColor={palette.onPrimary}
                    disabled={busy}
                    accessibilityLabel="Подтвердить подход"
                    onPress={() => onConfirm(set)}
                  />
                </View>
              </>
            )}
          </View>
        );
      })}

      <Text variant="labelSmall" style={{ color: palette.textMuted }}>
        * предложенные значения из плана не считаются фактом до подтверждения.
      </Text>

      {canEdit ? (
        <Button mode="outlined" disabled={busy} onPress={onAddWorkingSet}>
          Добавить подход
        </Button>
      ) : null}

      {canEdit && item.status !== 'COMPLETED' ? (
        <Button mode="outlined" disabled={busy} onPress={onCompleteExercise}>
          Завершить упражнение
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 48 },
  headerBlock: { gap: 4 },
  metaCard: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  emptyState: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 10 },
  activeCard: { borderWidth: 2, borderRadius: 12, padding: 14, gap: 10 },
  listBlock: { gap: 8 },
  compactCard: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compactText: { flex: 1, gap: 2 },
  tableHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  colIndex: { width: 48 },
  colWeight: { flex: 1.2 },
  colReps: { flex: 1 },
  colDone: { width: 56, alignItems: 'center', justifyContent: 'center' },
  input: { backgroundColor: 'transparent' },
  footerActions: { gap: 8, marginTop: 4 },
});