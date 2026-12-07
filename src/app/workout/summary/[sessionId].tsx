import { useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button, Text, TextInput } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RatingScale } from '@/components/workout/rating-scale';
import { ReadinessSurveyForm } from '@/components/workout/readiness-survey-form';
import { emptyReadinessDraft, type ReadinessDraft } from '@/domain/workout/readiness';
import { WORKOUT_SESSION_STATUS_LABEL } from '@/domain/workout/constants';
import {
  buildSessionResultSummary,
  formatKnownDuration,
  type SessionResultSummary,
} from '@/features/workout/build-session-result-summary';
import { saveCompletedSessionFeedback } from '@/features/workout/complete-session';
import {
  loadReadinessDraft,
  saveReadinessAnswers,
  shouldOfferReadiness,
  skipReadinessPhase,
} from '@/features/workout/readiness-flow';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { WORKOUT_STATUS_COLOR } from '@/theme/workout-status';
import { formatDisplayDate } from '@/utils/display-date';
import { errorMessage } from '@/utils/error-message';
import { appHref, oneParam } from '@/utils/route-params';

function formatMeters(meters: number): string {
  if (meters >= 1000) {
    return `${Math.round((meters / 1000) * 10) / 10} км`;
  }
  return `${Math.round(meters)} м`;
}

function MetricCard({
  icon,
  label,
  value,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  value: string;
}) {
  const { palette } = useResolvedTheme();
  return (
    <View
      style={[
        styles.metricCard,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}>
      <MaterialCommunityIcons name={icon} size={22} color={palette.primary} />
      <Text variant="labelSmall" style={{ color: palette.textMuted }}>
        {label}
      </Text>
      <Text variant="titleMedium" style={{ color: palette.text }}>
        {value}
      </Text>
    </View>
  );
}

export default function WorkoutSummaryScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const sessionId = oneParam(params.sessionId);

  const [summary, setSummary] = useState<SessionResultSummary | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [exercisesOpen, setExercisesOpen] = useState(false);
  const [offerPost, setOfferPost] = useState(false);
  const [postDraft, setPostDraft] = useState<ReadinessDraft>(emptyReadinessDraft());
  const [postFormKey, setPostFormKey] = useState(0);
  const [overallDifficulty, setOverallDifficulty] = useState<number | null>(null);
  const [comment, setComment] = useState('');

  const refresh = useCallback(async () => {
    if (!sessionId) {
      return;
    }
    try {
      const next = await buildSessionResultSummary(db, sessionId);
      setSummary(next);
      setOverallDifficulty(next.session.overallDifficulty);
      setComment(next.session.comments ?? '');
      const offer = await shouldOfferReadiness(db, sessionId, 'POST');
      setOfferPost(offer);
      if (offer) {
        const loaded = await loadReadinessDraft(db, sessionId, 'POST');
        setPostDraft(loaded.draft);
        setPostFormKey((value) => value + 1);
      }
      setMessage(null);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }, [db, sessionId]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const statusColor = useMemo(() => {
    const status = summary?.session.status;
    if (status === 'COMPLETED') {
      return WORKOUT_STATUS_COLOR.COMPLETED;
    }
    if (status === 'PARTIALLY_COMPLETED') {
      return WORKOUT_STATUS_COLOR.PARTIALLY_COMPLETED;
    }
    if (status === 'ABANDONED') {
      return WORKOUT_STATUS_COLOR.ABANDONED;
    }
    return palette.textMuted;
  }, [palette.textMuted, summary?.session.status]);

  async function finishWithFeedback(skipSurvey: boolean) {
    if (!sessionId || !summary) {
      return;
    }
    setBusy(true);
    try {
      await saveCompletedSessionFeedback(db, {
        sessionId,
        comments: comment.trim() || null,
        overallDifficulty,
      });
      if (!skipSurvey && offerPost) {
        await saveReadinessAnswers(db, {
          sessionId,
          phase: 'POST',
          draft: postDraft,
        });
      } else if (offerPost) {
        await skipReadinessPhase(db, sessionId, 'POST');
      }
      router.replace(appHref('/(tabs)'));
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (!sessionId) {
    return (
      <View style={[styles.screen, { backgroundColor: palette.background }]}>
        <Text style={{ color: palette.error }}>Тренировка не найдена.</Text>
      </View>
    );
  }

  const durationLabel = summary
    ? formatKnownDuration(summary.durationSeconds, summary.durationKnown)
    : null;
  const programLine = summary
    ? [
        summary.session.planSnapshot.programName,
        summary.session.planSnapshot.planningCycleNumber != null
          ? `цикл ${summary.session.planSnapshot.planningCycleNumber}`
          : null,
        formatDisplayDate(summary.session.localDate),
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const cardioRows =
    summary == null
      ? []
      : (
          [
            {
              key: 'swim',
              icon: 'swim' as const,
              title: 'Плавание',
              distance: summary.swim.distanceMeters,
              duration: summary.swim.durationSeconds,
              detail: summary.swim.detail,
            },
            {
              key: 'bike',
              icon: 'bike' as const,
              title: 'Велотренажёр',
              distance: summary.bike.distanceMeters,
              duration: summary.bike.durationSeconds,
              detail: summary.bike.detail,
            },
            {
              key: 'treadmill',
              icon: 'run' as const,
              title: 'Беговая дорожка',
              distance: summary.treadmill.distanceMeters,
              duration: summary.treadmill.durationSeconds,
              detail: summary.treadmill.detail,
            },
          ] as const
        ).filter(
          (row) =>
            row.distance != null || row.duration != null || (row.detail != null && row.detail.length > 0),
        );

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top + 56}>
      <Stack.Screen options={{ title: 'Итоги тренировки' }} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        {message ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {message}
          </Text>
        ) : null}

        {!summary ? (
          <Text style={{ color: palette.textMuted }}>Загрузка итогов…</Text>
        ) : (
          <>
            <View style={styles.hero}>
              <MaterialCommunityIcons name="check-circle" size={48} color={statusColor} />
              <Text variant="titleLarge" style={{ color: statusColor, textAlign: 'center' }}>
                {summary.session.status === 'COMPLETED'
                  ? 'Тренировка завершена'
                  : summary.session.status === 'PARTIALLY_COMPLETED'
                    ? 'Частично выполнена'
                    : WORKOUT_SESSION_STATUS_LABEL[summary.session.status]}
              </Text>
              <Text variant="headlineSmall" style={{ color: palette.text, textAlign: 'center' }}>
                {summary.session.title}
              </Text>
              {programLine ? (
                <Text
                  variant="bodyMedium"
                  style={{ color: palette.textMuted, textAlign: 'center' }}>
                  {programLine}
                </Text>
              ) : null}
            </View>

            <View style={styles.metricsGrid}>
              {durationLabel ? (
                <MetricCard icon="clock-outline" label="Продолжительность" value={durationLabel} />
              ) : null}
              {summary.plannedTotal > 0 ? (
                <MetricCard
                  icon="check-circle-outline"
                  label="Упражнения по плану"
                  value={`${summary.plannedCompleted} / ${summary.plannedTotal}`}
                />
              ) : summary.freeOrAddedCompleted > 0 ? (
                <MetricCard
                  icon="check-circle-outline"
                  label="Упражнения"
                  value={String(summary.freeOrAddedCompleted)}
                />
              ) : null}
              {summary.workingSets > 0 ? (
                <MetricCard
                  icon="dumbbell"
                  label="Рабочие подходы"
                  value={String(summary.workingSets)}
                />
              ) : null}
              {summary.warmupSets > 0 ? (
                <MetricCard
                  icon="fire"
                  label="Разминочные"
                  value={String(summary.warmupSets)}
                />
              ) : null}
              {summary.confirmedReps != null ? (
                <MetricCard
                  icon="counter"
                  label="Повторения"
                  value={String(summary.confirmedReps)}
                />
              ) : null}
              {summary.strengthVolumeKnown && summary.strengthVolumeKg != null ? (
                <MetricCard
                  icon="weight-kilogram"
                  label="Силовой объём"
                  value={`${summary.strengthVolumeKg.toLocaleString('ru-RU')} кг`}
                />
              ) : null}
            </View>

            {cardioRows.length > 0 ? (
              <View style={styles.section}>
                <Text variant="titleMedium" style={{ color: palette.text }}>
                  Кардио
                </Text>
                {cardioRows.map((row) => {
                  const parts: string[] = [];
                  if (row.detail) {
                    parts.push(row.detail);
                  }
                  if (row.duration != null) {
                    parts.push(`${Math.round(row.duration / 60)} мин`);
                  }
                  return (
                    <View
                      key={row.key}
                      style={[
                        styles.cardioRow,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}>
                      <MaterialCommunityIcons name={row.icon} size={22} color={palette.primary} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text variant="titleSmall" style={{ color: palette.text }}>
                          {row.title}
                        </Text>
                        {parts.length > 0 ? (
                          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                            {parts.join(' · ')}
                          </Text>
                        ) : null}
                      </View>
                      {row.distance != null ? (
                        <Text variant="titleMedium" style={{ color: palette.text }}>
                          {formatMeters(row.distance)}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            {summary.planPercent != null ? (
              <View
                style={[
                  styles.planCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}>
                <View style={styles.planHeader}>
                  <Text variant="titleMedium" style={{ color: palette.text }}>
                    Выполнение плана
                  </Text>
                  <Text variant="titleLarge" style={{ color: statusColor }}>
                    {`${summary.planPercent}%`}
                  </Text>
                </View>
                <View style={[styles.progressTrack, { backgroundColor: palette.border }]}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        backgroundColor: statusColor,
                        width: `${Math.max(0, Math.min(100, summary.planPercent))}%`,
                      },
                    ]}
                  />
                </View>
                <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                  {`${summary.plannedCompleted} из ${summary.plannedTotal} запланированных упражнений завершено`}
                  {summary.plannedPartial > 0
                    ? ` · частично: ${summary.plannedPartial}`
                    : ''}
                </Text>
              </View>
            ) : null}

            <Pressable
              onPress={() => setExercisesOpen((value) => !value)}
              style={[
                styles.expandRow,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}>
              <View style={{ flex: 1 }}>
                <Text variant="titleSmall" style={{ color: palette.text }}>
                  Результаты упражнений
                </Text>
                <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                  Посмотреть подробные результаты
                </Text>
              </View>
              <MaterialCommunityIcons
                name={exercisesOpen ? 'chevron-up' : 'chevron-down'}
                size={24}
                color={palette.textMuted}
              />
            </Pressable>
            {exercisesOpen
              ? summary.exercises.map((row) => (
                  <View
                    key={row.itemId}
                    style={[
                      styles.exerciseRow,
                      { borderBottomColor: palette.border },
                    ]}>
                    <Text variant="bodyLarge" style={{ color: palette.text, flex: 1 }}>
                      {row.name}
                    </Text>
                    <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                      {row.detail ?? row.status}
                    </Text>
                  </View>
                ))
              : null}

            <View style={styles.section}>
              <Text variant="titleMedium" style={{ color: palette.text }}>
                Как прошла тренировка?
              </Text>
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                Субъективная оценка. Все ответы необязательны. Можно заполнить позже.
              </Text>

              <RatingScale
                label="Общая сложность"
                value={overallDifficulty}
                max={10}
                lowLabel="Очень легко"
                highLabel="На пределе"
                onChange={setOverallDifficulty}
              />

              {offerPost ? (
                <ReadinessSurveyForm
                  key={postFormKey}
                  phase="POST"
                  draft={postDraft}
                  onChange={setPostDraft}
                />
              ) : null}

              <TextInput
                mode="outlined"
                label="Комментарий к тренировке"
                value={comment}
                onChangeText={setComment}
                multiline
                placeholder="Что сегодня получилось? Что было сложным?"
                outlineColor={palette.border}
                activeOutlineColor={palette.primary}
                textColor={palette.text}
                style={{ backgroundColor: palette.card }}
              />
            </View>

            <Button
              mode="contained"
              loading={busy}
              disabled={busy}
              onPress={() => void finishWithFeedback(false)}>
              Сохранить и завершить
            </Button>
            <Button
              mode="text"
              disabled={busy}
              onPress={() => void finishWithFeedback(true)}>
              Пропустить оценку
            </Button>
            <Button
              mode="text"
              disabled={busy}
              onPress={() => router.push(appHref(`/workout/${sessionId}`))}>
              Открыть подробные результаты
            </Button>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 14, padding: 16 },
  hero: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricCard: {
    borderRadius: 12,
    borderWidth: 1,
    flexBasis: '47%',
    flexGrow: 1,
    gap: 4,
    minWidth: 140,
    padding: 12,
  },
  section: { gap: 10 },
  cardioRow: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    padding: 12,
  },
  planCard: { borderRadius: 12, borderWidth: 1, gap: 8, padding: 12 },
  planHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  progressTrack: { borderRadius: 999, height: 8, overflow: 'hidden' },
  progressFill: { height: '100%' },
  expandRow: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    padding: 12,
  },
  exerciseRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 10,
  },
});
