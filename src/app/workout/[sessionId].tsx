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
import { Stack, router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EntityPhotoThumb } from '@/components/entity-photo-thumb';
import { SessionPhotosSheet } from '@/components/session-photos-sheet';
import { CardioBikePanel } from '@/components/workout/cardio-bike-panel';
import { CardioSwimmingPanel } from '@/components/workout/cardio-swimming-panel';
import { CardioTreadmillPanel } from '@/components/workout/cardio-treadmill-panel';
import { RestTimerBar } from '@/components/workout/rest-timer-bar';
import { SessionExercisePreviewCard } from '@/components/workout/session-exercise-preview-card';
import { SessionEquipmentActions } from '@/components/workout/session-equipment-actions';
import { StrengthSetsPanel } from '@/components/workout/strength-sets-panel';
import { listCardioIntervalsBySession } from '@/database/repositories/cardio-intervals-repository';
import { WorkoutStatusRow } from '@/components/workout-status-row';
import { OverflowMenu } from '@/components/ui/overflow-menu';
import { useExercisePickerStore } from '@/stores/exercise-picker-store';
import { getExercise } from '@/database/repositories/exercises-repository';
import {
  mapEquipmentPhotoThumbs,
  mapExercisePhotoThumbs,
  resolvePreferredThumb,
  type EntityPhotoThumbInfo,
} from '@/database/repositories/photo-thumbs-repository';
import { getAppSettings } from '@/database/repositories/settings-repository';
import { listStrengthSetsByWorkoutItem } from '@/database/repositories/strength-sets-repository';
import { listWorkoutItemsBySession } from '@/database/repositories/workout-items-repository';
import {
  countConfirmedResults,
  getWorkoutSession,
} from '@/database/repositories/workout-sessions-repository';
import type {
  CardioTotalsSource,
  WeightAccountingMode,
} from '@/domain/workout/constants';
import type {
  BikeActualParams,
  CardioIntervalDraft,
  SwimmingActualParams,
  TreadmillActualParams,
} from '@/domain/workout/cardio-params';
import { isCardioLoadKind } from '@/domain/exercises/constants';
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
  addHistoricalStrengthSet,
  editHistoricalStrengthSet,
  removeHistoricalStrengthSet,
} from '@/features/workout/historical-edit';
import {
  addStrengthSetToItem,
  editConfirmedStrengthSet,
  removeStrengthSet,
  setWeightAccountingModeForItem,
  unconfirmStrengthSet,
} from '@/features/workout/manage-strength-sets';
import {
  shouldOfferReadiness,
} from '@/features/workout/readiness-flow';
import { cancelManualDraftSession } from '@/features/workout/start-manual-session';
import { setSessionRestOverrideForItem } from '@/features/workout/session-rest-override';
import {
  readSessionRestOverride,
  resolveRestForWorkoutItem,
} from '@/features/workout/resolve-rest-settings';
import type { RestPolicy } from '@/domain/workout/rest-policy';
import { pauseWorkoutSession, resumeWorkoutSession } from '@/features/workout/pause-resume-session';
import {
  findPreviousComparableCardioResult,
  findPreviousComparableResult,
  type PreviousComparableResult,
} from '@/features/workout/previous-comparable-result';
import { cardioActualParamsSchema } from '@/domain/workout/cardio-params';
import { reopenWorkoutSession } from '@/features/workout/reopen-session';
import { skipWorkoutItem } from '@/features/workout/replace-and-skip';
import {
  canHardRemoveWorkoutItem,
  removeWorkoutItemFromSession,
  removeWorkoutItemWarning,
} from '@/features/workout/remove-workout-item';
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
import { ensurePlannedCardioSessionForItem } from '@/features/workout/create-cardio-session';
import { confirmCardioSession } from '@/features/workout/manage-cardio-session';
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
    if (
      parsed.success &&
      parsed.data.kind === 'strength' &&
      parsed.data.freeForm !== true &&
      parsed.data.sets != null &&
      parsed.data.sets > 0
    ) {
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
    return 'Без плановой цели';
  }
  if (plannedWorking == null) {
    const confirmed = working.filter((set) => set.status === 'CONFIRMED').length;
    return confirmed > 0 ? `Выполнено: ${confirmed} подх.` : 'Без плановой цели';
  }
  const first = working[0] ?? null;
  const count = plannedWorking;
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

  if (view.cardio?.status === 'CONFIRMED') {
    try {
      const actual = JSON.parse(view.cardio.actualParamsJson) as {
        kind?: string;
        distanceMeters?: number | null;
        durationSeconds?: number | null;
        resistanceLevel?: number | null;
      };
      if (actual.kind === 'swimming') {
        const parts: string[] = [];
        if (actual.distanceMeters != null) {
          parts.push(`${Math.round(actual.distanceMeters)} м`);
        }
        if (actual.durationSeconds != null) {
          parts.push(`${Math.round(actual.durationSeconds / 60)} мин`);
        }
        return parts.length > 0 ? parts.join(' · ') : 'Результат сохранён';
      }
      if (actual.kind === 'bike' || actual.kind === 'treadmill') {
        const parts: string[] = [];
        if (actual.distanceMeters != null) {
          parts.push(`${Math.round((actual.distanceMeters / 1000) * 10) / 10} км`);
        }
        if (actual.durationSeconds != null) {
          parts.push(`${Math.round(actual.durationSeconds / 60)} мин`);
        }
        return parts.length > 0 ? parts.join(' · ') : 'Результат сохранён';
      }
    } catch {
      return 'Результат сохранён';
    }
  }

  try {
    const parsed = planLoadParamsSchema.safeParse(JSON.parse(view.item.planParamsJson));
    if (!parsed.success || parsed.data.freeForm === true) {
      return 'Без плановой цели';
    }
    if (parsed.data.kind === 'swimming') {
      if (parsed.data.distanceMeters == null) {
        return 'Без плановой цели';
      }
      return `План ${parsed.data.distanceMeters} м`;
    }
    if (parsed.data.kind === 'bike') {
      const parts: string[] = ['План'];
      if (parsed.data.distanceMeters != null) {
        parts.push(`${parsed.data.distanceMeters / 1000} км`);
      }
      if (parsed.data.durationSeconds != null) {
        parts.push(`${Math.round(parsed.data.durationSeconds / 60)} мин`);
      }
      if (parsed.data.resistanceLevel != null) {
        parts.push(`ур. ${parsed.data.resistanceLevel}`);
      }
      return parts.length > 1 ? parts.join(' · ') : 'Без плановой цели';
    }
    if (parsed.data.kind === 'treadmill') {
      const parts: string[] = ['План'];
      if (parsed.data.distanceMeters != null) {
        parts.push(`${parsed.data.distanceMeters / 1000} км`);
      }
      if (parsed.data.durationSeconds != null) {
        parts.push(`${Math.round(parsed.data.durationSeconds / 60)} мин`);
      }
      return parts.length > 1 ? parts.join(' ') : 'Без плановой цели';
    }
  } catch {
    // ignore
  }
  return 'Без плановой цели';
}

function completionAlertMessage(summary: {
  completedItems: number;
  partialItems: number;
  remainingItems: number;
  confirmedResults: number;
  confirmedStrengthSets: number;
  swimDistanceMeters: number | null;
  swimDurationSeconds: number | null;
  bikeDistanceMeters: number | null;
  bikeDurationSeconds: number | null;
  treadmillDistanceMeters: number | null;
  treadmillDurationSeconds: number | null;
}): string {
  const lines = [
    `Выполнено упражнений: ${summary.completedItems}`,
    `Частично выполнено: ${summary.partialItems}`,
    `Осталось: ${summary.remainingItems}`,
    `Подтверждено результатов: ${summary.confirmedResults}`,
  ];
  if (summary.confirmedStrengthSets > 0) {
    lines.push(`Силовые подходы: ${summary.confirmedStrengthSets}`);
  }
  if (summary.swimDistanceMeters != null || summary.swimDurationSeconds != null) {
    const swim: string[] = [];
    if (summary.swimDistanceMeters != null) {
      swim.push(`${Math.round(summary.swimDistanceMeters)} м`);
    }
    if (summary.swimDurationSeconds != null) {
      swim.push(`${Math.round(summary.swimDurationSeconds / 60)} мин`);
    }
    lines.push(`Плавание: ${swim.join(' · ')}`);
  }
  if (summary.bikeDistanceMeters != null || summary.bikeDurationSeconds != null) {
    const bike: string[] = [];
    if (summary.bikeDistanceMeters != null) {
      bike.push(`${Math.round((summary.bikeDistanceMeters / 1000) * 10) / 10} км`);
    }
    if (summary.bikeDurationSeconds != null) {
      bike.push(`${Math.round(summary.bikeDurationSeconds / 60)} мин`);
    }
    lines.push(`Велотренажёр: ${bike.join(' · ')}`);
  }
  if (summary.treadmillDistanceMeters != null || summary.treadmillDurationSeconds != null) {
    const treadmill: string[] = [];
    if (summary.treadmillDistanceMeters != null) {
      treadmill.push(
        `${Math.round((summary.treadmillDistanceMeters / 1000) * 10) / 10} км`,
      );
    }
    if (summary.treadmillDurationSeconds != null) {
      treadmill.push(`${Math.round(summary.treadmillDurationSeconds / 60)} мин`);
    }
    lines.push(`Беговая дорожка: ${treadmill.join(' · ')}`);
  }
  lines.push('', 'Незавершённые упражнения не будут записаны как выполненные.');
  return lines.join('\n');
}

export default function ActiveWorkoutScreen() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    sessionId?: string | string[];
    mode?: string | string[];
  }>();
  const sessionId = oneParam(params.sessionId);
  const screenMode = oneParam(params.mode);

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
  const [photosOpen, setPhotosOpen] = useState(false);
  const [iconByExerciseId, setIconByExerciseId] = useState<Record<string, string | null>>({});
  const [exerciseThumbs, setExerciseThumbs] = useState<Record<string, EntityPhotoThumbInfo>>({});
  const [equipmentThumbs, setEquipmentThumbs] = useState<Record<string, EntityPhotoThumbInfo>>({});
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
      const cardio = isCardioLoadKind(item.loadKind)
        ? await ensurePlannedCardioSessionForItem(db, item)
        : null;
      const cardioIntervals = cardio
        ? await listCardioIntervalsBySession(db, cardio.id)
        : [];
      views.push({ item, sets, cardio, cardioIntervals });
    }
    setItems(views);
    setConfirmedCount(await countConfirmedResults(db, next.id));

    const iconMap: Record<string, string | null> = {};
    const uniqueExerciseIds = [...new Set(views.map((view) => view.item.exerciseId))];
    const uniqueEquipmentIds = [
      ...new Set(
        views
          .map((view) => view.item.equipmentId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    await Promise.all(
      uniqueExerciseIds.map(async (exerciseId) => {
        const exercise = await getExercise(db, exerciseId);
        iconMap[exerciseId] = exercise?.iconKey ?? null;
      }),
    );
    setIconByExerciseId(iconMap);
    setExerciseThumbs(await mapExercisePhotoThumbs(db, uniqueExerciseIds));
    setEquipmentThumbs(await mapEquipmentPhotoThumbs(db, uniqueEquipmentIds));

    const preferred = await getActiveWorkoutItemPreference(db, next.id);
    const resolved = resolveActiveWorkoutItemId(views, preferred);
    setActiveItemId(resolved);

    const timerView = await getRestTimerViewForSession(db, next.id);
    setRestView(timerView);
    if (timerView?.isExpired && next.source !== 'MANUAL') {
      await signalRestTimerCompleted(await getAppSettings(db));
    }

    const openStatuses = next.status === 'IN_PROGRESS' || next.status === 'PAUSED';
    if (openStatuses && screenMode !== 'historical-edit') {
      try {
        const offerPre = await shouldOfferReadiness(db, next.id, 'PRE');
        if (offerPre) {
          router.replace(appHref(`/workout/readiness/${next.id}?phase=PRE`));
        }
      } catch {
        // опрос не блокирует тренировку
      }
    }
  }, [db, screenMode, sessionId]);

  useFocusEffect(
    useCallback(() => {
      void reload().catch((error: unknown) => {
        logWorkoutDiagnostic(error, 'reload');
        setMessage(toUserFacingWorkoutError(error));
      });
    }, [reload]),
  );

  const isOpen = session?.status === 'IN_PROGRESS' || session?.status === 'PAUSED';
  const isHistoricalEdit = screenMode === 'historical-edit' && Boolean(session) && !isOpen;
  const canEditResults = Boolean(isOpen || isHistoricalEdit);
  const showRestTimer = Boolean(isOpen && session?.source !== 'MANUAL' && !isHistoricalEdit);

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
    if (!session || !activeView) {
      return;
    }
    if (!settings.suggestPreviousResultsEnabled) {
      return;
    }
    const itemId = activeView.item.id;
    let cancelled = false;

    const loadPrevious = async () => {
      if (activeView.item.loadKind === 'strength') {
        const mode = weightModeFromSets(activeView.sets);
        const template = activeView.sets[0] ?? null;
        return findPreviousComparableResult(db, {
          currentSessionId: session.id,
          exerciseId: activeView.item.exerciseId,
          equipmentId: activeView.item.equipmentId,
          weightAccountingMode: mode,
          implementCount: template?.implementCount ?? null,
          side: template?.side ?? null,
        });
      }
      if (!isCardioLoadKind(activeView.item.loadKind)) {
        return null;
      }
      let mode: string | null = null;
      if (activeView.cardio) {
        const parsed = cardioActualParamsSchema.safeParse(
          JSON.parse(activeView.cardio.actualParamsJson),
        );
        if (parsed.success && parsed.data.kind === 'treadmill') {
          mode = parsed.data.mode;
        }
      }
      return findPreviousComparableCardioResult(db, {
        currentSessionId: session.id,
        exerciseId: activeView.item.exerciseId,
        equipmentId: activeView.item.equipmentId,
        loadKind: activeView.item.loadKind,
        mode,
      });
    };

    void loadPrevious()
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

  function openExercisePick(href: Href, scenario: 'session_add' | 'session_replace') {
    useExercisePickerStore.getState().clearSelected(scenario);
    router.push(href);
  }

  const addExerciseHref = session
    ? appHref(`/exercises/pick?scenario=session_add&sessionId=${session.id}`)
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
    if (isHistoricalEdit) {
      await editHistoricalStrengthSet(db, {
        setId: input.set.id,
        weightKg: input.weightKg,
        reps: input.reps,
        rirSelection: input.rirSelection,
      });
      return;
    }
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
                    openExercisePick(addExerciseHref, 'session_add');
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
                router.replace(appHref(`/workout/summary/${session.id}`));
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
                router.replace(appHref(`/workout/summary/${session.id}`));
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
                    title:
                      session.source === 'MANUAL'
                        ? 'Отменить внесение'
                        : 'Ошибочный запуск',
                    destructive: true,
                    onPress: () => {
                      Alert.alert(
                        session.source === 'MANUAL'
                          ? 'Отменить внесение?'
                          : 'Аннулировать запуск?',
                        'Только если нет сохранённых результатов.',
                        [
                          { text: 'Отмена', style: 'cancel' },
                          {
                            text:
                              session.source === 'MANUAL' ? 'Отменить' : 'Аннулировать',
                            style: 'destructive',
                            onPress: () =>
                              void runAction(async () => {
                                if (session.source === 'MANUAL') {
                                  await cancelManualDraftSession(db, session.id);
                                } else {
                                  await discardWorkoutSession(db, session.id);
                                }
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
      {session && isHistoricalEdit ? (
        <View style={[styles.modeBanner, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Text variant="bodyMedium" style={{ color: palette.warning }}>
            Режим правки прошлых результатов. Таймер и завершение недоступны.
          </Text>
        </View>
      ) : null}
      {session && !isOpen && !isHistoricalEdit ? (
        <View style={[styles.modeBanner, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            Просмотр сохранённых результатов. Данные не изменяются.
          </Text>
          <Button
            compact
            mode="text"
            onPress={() => router.push(appHref(`/workout/summary/${session.id}`))}>
            Открыть итоги
          </Button>
        </View>
      ) : null}
      {session && showRestTimer ? (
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
                iconKey={iconByExerciseId[activeView.item.exerciseId] ?? null}
                photoThumb={resolvePreferredThumb({
                  equipment: activeView.item.equipmentId
                    ? equipmentThumbs[activeView.item.equipmentId]
                    : null,
                  exercise: exerciseThumbs[activeView.item.exerciseId],
                })}
                isOpenSession={Boolean(canEditResults)}
                hideActiveControls={Boolean(isHistoricalEdit)}
                busy={busy}
                palette={palette}
                weightStepKg={1}
                preferredPoolLengthMeters={settings.preferredPoolLengthMeters}
                onOpenPhotos={() => setPhotosOpen(true)}
                previous={
                  settings.suggestPreviousResultsEnabled
                    ? (previousByItem[activeView.item.id] ?? null)
                    : null
                }
                pendingOpenSetId={pendingOpenSetId}
                onPendingOpenConsumed={() => setPendingOpenSetId(null)}
                onEquipmentChanged={() => {
                  void reload().catch((error: unknown) => {
                    setMessage(toUserFacingWorkoutError(error));
                  });
                }}
                onSaveSet={(input) =>
                  void runAction(async () => {
                    await saveSet(input);
                  }, 'save_set')
                }
                onConfirmCardio={(input) =>
                  void runAction(async () => {
                    await confirmCardioSession(db, {
                      workoutItemId: activeView.item.id,
                      actual: input.actual,
                      totalsSource: input.totalsSource,
                      intervals: input.intervals,
                      mode: isHistoricalEdit ? 'historical' : 'open',
                    });
                  }, 'save_set')
                }
                onCompleteExercise={() =>
                  void runAction(async () => {
                    if (isHistoricalEdit) {
                      return;
                    }
                    await finishActiveExercise();
                  })
                }
                onAddWorkingSet={() =>
                  void runAction(async () => {
                    if (isHistoricalEdit) {
                      await addHistoricalStrengthSet(db, {
                        workoutItemId: activeView.item.id,
                        setType: 'WORKING',
                        weightKg: null,
                        reps: 1,
                      });
                      return;
                    }
                    const created = await addWorkingSetToItem(db, activeView.item.id);
                    setPendingOpenSetId(created.id);
                  }, 'save_set')
                }
                onAddWarmup={() =>
                  void runAction(async () => {
                    if (isHistoricalEdit) {
                      await addHistoricalStrengthSet(db, {
                        workoutItemId: activeView.item.id,
                        setType: 'WARMUP',
                        weightKg: null,
                        reps: 1,
                      });
                      return;
                    }
                    const created = await addStrengthSetToItem(db, {
                      workoutItemId: activeView.item.id,
                      setType: 'WARMUP',
                    });
                    setPendingOpenSetId(created.id);
                  }, 'save_set')
                }
                onUnconfirm={(setId) =>
                  void runAction(async () => {
                    if (isHistoricalEdit) {
                      throw new Error(
                        'В историческом режиме удалите ошибочный подход, а не снимайте подтверждение.',
                      );
                    }
                    await unconfirmStrengthSet(db, setId);
                  }, 'save_set')
                }
                onDeleteSet={(setId) =>
                  void runAction(async () => {
                    if (isHistoricalEdit) {
                      await removeHistoricalStrengthSet(db, setId);
                      return;
                    }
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
                onReplaceExercise={() => {
                  if (!session) {
                    return;
                  }
                  openExercisePick(
                    appHref(
                      `/exercises/pick?scenario=session_replace&sessionId=${session.id}&replaceItemId=${activeView.item.id}`,
                    ),
                    'session_replace',
                  );
                }}
                onRemoveExercise={() => {
                  if (!isOpen || !session) {
                    setMessage(
                      'Удалять упражнения можно только в незавершённой тренировке. Сначала возобновите её.',
                    );
                    return;
                  }
                  const itemId = activeView.item.id;
                  const sessionIdForRemove = session.id;
                  const hasConfirmedStrength = activeView.sets.some(
                    (set) => set.status === 'CONFIRMED',
                  );
                  const hasConfirmedCardio = activeView.cardio?.status === 'CONFIRMED';
                  const warning = removeWorkoutItemWarning({
                    addSource: activeView.item.addSource,
                    hasConfirmedStrength,
                    hasConfirmedCardio,
                    exerciseName: activeView.item.exerciseNameSnapshot,
                  });
                  // После закрытия Paper Menu Alert на Android надёжнее с небольшой задержкой.
                  setTimeout(() => {
                    Alert.alert(warning.title, warning.message, [
                      { text: 'Отмена', style: 'cancel' },
                      {
                        text: 'Удалить',
                        style: 'destructive',
                        onPress: () => {
                          void runAction(async () => {
                            const nextId = suggestNextIncompleteItemId(items, itemId);
                            await removeWorkoutItemFromSession(db, {
                              workoutItemId: itemId,
                            });
                            if (nextId) {
                              await setActiveWorkoutItemPreference(
                                db,
                                sessionIdForRemove,
                                nextId,
                              );
                              setActiveItemId(nextId);
                            } else {
                              setActiveItemId(null);
                            }
                          });
                        },
                      },
                    ]);
                  }, 50);
                }}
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
                    onPress={() => openExercisePick(addExerciseHref, 'session_add')}>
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
                {remainingViews.map((view) => {
                  const thumb = resolvePreferredThumb({
                    equipment: view.item.equipmentId
                      ? equipmentThumbs[view.item.equipmentId]
                      : null,
                    exercise: exerciseThumbs[view.item.exerciseId],
                  });
                  return (
                    <SessionExercisePreviewCard
                      key={view.item.id}
                      title={view.item.exerciseNameSnapshot}
                      subtitle={otherItemSubtitle(view)}
                      status={resolveUserFacingExerciseStatus({
                        item: view.item,
                        sets: view.sets,
                        isActive: false,
                        cardioConfirmed: view.cardio?.status === 'CONFIRMED',
                      })}
                      relativePath={thumb.relativePath}
                      photoCount={thumb.photoCount}
                      iconKey={iconByExerciseId[view.item.exerciseId] ?? null}
                      onPress={() => void selectItem(view.item.id)}
                    />
                  );
                })}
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
                  ? partitions.hidden.map((view) => {
                      const thumb = resolvePreferredThumb({
                        equipment: view.item.equipmentId
                          ? equipmentThumbs[view.item.equipmentId]
                          : null,
                        exercise: exerciseThumbs[view.item.exerciseId],
                      });
                      return (
                        <SessionExercisePreviewCard
                          key={view.item.id}
                          title={view.item.exerciseNameSnapshot}
                          subtitle={otherItemSubtitle(view)}
                          status={resolveUserFacingExerciseStatus({
                            item: view.item,
                            sets: view.sets,
                            isActive: false,
                            cardioConfirmed: view.cardio?.status === 'CONFIRMED',
                          })}
                          relativePath={thumb.relativePath}
                          photoCount={thumb.photoCount}
                          iconKey={iconByExerciseId[view.item.exerciseId] ?? null}
                          onPress={() => void selectItem(view.item.id)}
                        />
                      );
                    })
                  : null}
              </View>
            ) : null}

            <View style={styles.footerActions}>
              {isOpen && addExerciseHref ? (
                <Button
                  mode="outlined"
                  disabled={busy}
                  onPress={() => openExercisePick(addExerciseHref, 'session_add')}>
                  Добавить упражнение
                </Button>
              ) : null}
              {isHistoricalEdit ? (
                <Button mode="contained" onPress={() => router.back()}>
                  Готово
                </Button>
              ) : !isOpen ? (
                <>
                  {canReopenToday ? (
                    <Button mode="contained" disabled={busy} onPress={promptReopenSession}>
                      Возобновить тренировку
                    </Button>
                  ) : null}
                  <Button
                    mode="outlined"
                    onPress={() =>
                      router.push(appHref(`/workout/summary/${session?.id ?? ''}`))
                    }>
                    Итоги
                  </Button>
                  <Button
                    mode="outlined"
                    onPress={() =>
                      router.push(
                        appHref(`/workout/${session?.id ?? ''}?mode=historical-edit`),
                      )
                    }>
                    Редактировать результаты
                  </Button>
                  <Button mode="text" onPress={() => router.back()}>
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
      {activeView ? (
        <SessionPhotosSheet
          key={activeView.item.id}
          visible={photosOpen}
          exerciseId={activeView.item.exerciseId}
          exerciseName={activeView.item.exerciseNameSnapshot}
          equipmentId={activeView.item.equipmentId}
          equipmentName={equipmentNameFromItem(activeView.item)}
          editable={Boolean(isOpen)}
          onClose={() => setPhotosOpen(false)}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

function ActiveExerciseCard(props: {
  view: WorkoutItemWithSets;
  iconKey: string | null;
  photoThumb: { relativePath: string | null; photoCount: number };
  isOpenSession: boolean;
  /** Историческая правка: без завершения упражнения / skip / replace. */
  hideActiveControls?: boolean;
  busy: boolean;
  palette: ReturnType<typeof useResolvedTheme>['palette'];
  weightStepKg: number;
  preferredPoolLengthMeters: number | null;
  previous: PreviousComparableResult | null;
  pendingOpenSetId: string | null;
  onPendingOpenConsumed: () => void;
  onOpenPhotos: () => void;
  onSaveSet: (input: {
    set: StrengthSet;
    weightKg: number | null;
    reps: number;
    rirSelection?: RirSelection;
    isCorrection: boolean;
  }) => void;
  onConfirmCardio: (input: {
    actual: SwimmingActualParams | BikeActualParams | TreadmillActualParams;
    totalsSource?: CardioTotalsSource;
    intervals?: CardioIntervalDraft[];
  }) => void;
  onCompleteExercise: () => void;
  onAddWorkingSet: () => void;
  onAddWarmup: () => void;
  onUnconfirm: (setId: string) => void;
  onDeleteSet: (setId: string) => void;
  onChangeWeightMode: (mode: WeightAccountingMode) => void;
  onSkipExercise: () => void;
  onReplaceExercise: () => void;
  onRemoveExercise: () => void;
  onSessionRestOverride: (policy: RestPolicy | null) => void;
  onResumeExercise: () => void;
  onEquipmentChanged: () => void;
}) {
  const {
    view,
    iconKey,
    photoThumb,
    isOpenSession,
    hideActiveControls = false,
    busy,
    palette,
    weightStepKg,
    preferredPoolLengthMeters,
    previous,
    pendingOpenSetId,
    onPendingOpenConsumed,
    onOpenPhotos,
    onSaveSet,
    onConfirmCardio,
    onCompleteExercise,
    onAddWorkingSet,
    onAddWarmup,
    onUnconfirm,
    onDeleteSet,
    onChangeWeightMode,
    onSkipExercise,
    onReplaceExercise,
    onRemoveExercise,
    onSessionRestOverride,
    onResumeExercise,
    onEquipmentChanged,
  } = props;
  const { item, sets, cardio, cardioIntervals } = view;
  const equipmentName = equipmentNameFromItem(item);
  const weightMode = weightModeFromSets(sets);
  const plannedWorking = plannedWorkingFromItem(item);
  const needsResume =
    !hideActiveControls &&
    (item.status === 'COMPLETED' ||
      item.status === 'PARTIAL' ||
      item.status === 'SKIPPED');
  const canEdit = isOpenSession && item.status !== 'REPLACED';
  /** Добавление подходов / завершение — только в рабочем статусе (или historical-edit). */
  const canRun =
    isOpenSession &&
    (hideActiveControls ||
      item.status === 'NOT_STARTED' ||
      item.status === 'IN_PROGRESS');
  const canRemove =
    !hideActiveControls &&
    canHardRemoveWorkoutItem({
      addSource: item.addSource,
      itemStatus: item.status,
      hasConfirmedStrength: sets.some((set) => set.status === 'CONFIRMED'),
      hasConfirmedCardio: cardio?.status === 'CONFIRMED',
    });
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
          {isOpenSession && item.status !== 'REPLACED' ? (
            <OverflowMenu
              accessibilityLabel="Действия упражнения"
              items={[
                ...(item.loadKind === 'strength'
                  ? [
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
                    ]
                  : []),
                ...(!hideActiveControls
                  ? [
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
                      {
                        key: 'replace',
                        title: 'Заменить упражнение',
                        onPress: onReplaceExercise,
                      },
                    ]
                  : []),
                ...(canRemove
                  ? [
                      {
                        key: 'remove',
                        title: 'Удалить из тренировки',
                        onPress: onRemoveExercise,
                        destructive: true,
                      },
                    ]
                  : []),
              ]}
            />
          ) : null}
        </View>

        <View style={styles.activeTitleRow}>
          <EntityPhotoThumb
            relativePath={photoThumb.relativePath}
            photoCount={photoThumb.photoCount}
            iconKey={iconKey}
            size="expanded"
            editable={isOpenSession}
            onPress={onOpenPhotos}
            accessibilityLabel="Фотографии упражнения"
          />
          <Text variant="titleLarge" style={{ color: palette.text, flex: 1 }} numberOfLines={3}>
            {item.exerciseNameSnapshot}
          </Text>
        </View>
        {item.loadKind === 'strength' ? (
          <SessionEquipmentActions
            workoutItemId={item.id}
            exerciseId={item.exerciseId}
            equipmentId={item.equipmentId}
            equipmentName={equipmentName}
            enabled={isOpenSession && canEdit}
            onChanged={onEquipmentChanged}
          />
        ) : equipmentName ? (
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            {equipmentName}
          </Text>
        ) : null}
        {item.loadKind === 'strength' ? (
          <>
            <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
              {planSummary(sets, plannedWorking)}
            </Text>
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {previous
                ? `Предыдущий: ${previous.displayDate} · ${previous.summaryLabel}`
                : 'Нет предыдущих результатов'}
            </Text>
          </>
        ) : null}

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
            onCompleteExercise={hideActiveControls ? () => undefined : onCompleteExercise}
          />
        ) : null}

        {item.loadKind === 'bike' && cardio ? (
          <CardioBikePanel
            key={`${cardio.id}:${cardio.updatedAt}`}
            planParamsJson={item.planParamsJson}
            cardio={cardio}
            canEdit={canEdit}
            allowRunActions={canRun}
            busy={busy}
            previousLabel={
              previous
                ? `Предыдущий: ${previous.displayDate} · ${previous.summaryLabel}`
                : null
            }
            onConfirm={(actual) => onConfirmCardio({ actual })}
            onCompleteExercise={hideActiveControls ? () => undefined : onCompleteExercise}
          />
        ) : null}

        {item.loadKind === 'treadmill' && cardio ? (
          <CardioTreadmillPanel
            key={`${cardio.id}:${cardio.updatedAt}`}
            planParamsJson={item.planParamsJson}
            cardio={cardio}
            canEdit={canEdit}
            allowRunActions={canRun}
            busy={busy}
            previousLabel={
              previous
                ? `Предыдущий: ${previous.displayDate} · ${previous.summaryLabel}`
                : null
            }
            onConfirm={(actual) => onConfirmCardio({ actual })}
            onCompleteExercise={hideActiveControls ? () => undefined : onCompleteExercise}
          />
        ) : null}

        {item.loadKind === 'swimming' && cardio ? (
          <CardioSwimmingPanel
            key={`${cardio.id}:${cardio.updatedAt}`}
            planParamsJson={item.planParamsJson}
            cardio={cardio}
            intervals={cardioIntervals}
            preferredPoolLengthMeters={preferredPoolLengthMeters}
            canEdit={canEdit}
            allowRunActions={canRun}
            busy={busy}
            previousLabel={
              previous
                ? `Предыдущий: ${previous.displayDate} · ${previous.summaryLabel}`
                : null
            }
            onConfirm={(input) =>
              onConfirmCardio({
                actual: input.actual,
                totalsSource: input.totalsSource,
                intervals: input.intervals,
              })
            }
            onCompleteExercise={hideActiveControls ? () => undefined : onCompleteExercise}
          />
        ) : null}

        {isCardioLoadKind(item.loadKind) && !cardio ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            Кардиосессия не найдена. Перезапустите экран или добавьте упражнение заново.
          </Text>
        ) : null}

        {canRemove && isOpenSession ? (
          <Button
            mode="outlined"
            textColor={palette.error}
            disabled={busy}
            onPress={onRemoveExercise}
            contentStyle={{ minHeight: 44 }}>
            Удалить из тренировки
          </Button>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 12 },
  modeBanner: {
    borderBottomWidth: 1,
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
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
  activeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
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
