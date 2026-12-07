import { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button, Menu, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OverflowMenu } from '@/components/ui/overflow-menu';
import { WORKOUT_SESSION_STATUS_LABEL } from '@/domain/workout/constants';
import {
  listHistorySessions,
  type HistoryPeriodFilter,
  type HistoryProgramFilter,
  type HistorySessionCard,
} from '@/features/progress/list-history-sessions';
import { assertHistoricalEditAllowed } from '@/features/workout/historical-edit';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { WORKOUT_STATUS_COLOR } from '@/theme/workout-status';
import { formatDisplayDateWithWeekday } from '@/utils/display-date';
import { errorMessage } from '@/utils/error-message';
import { formatKnownDuration } from '@/features/workout/build-session-result-summary';
import { appHref } from '@/utils/route-params';

const PERIOD_OPTIONS: { id: HistoryPeriodFilter; label: string }[] = [
  { id: '7d', label: 'Последние 7 дней' },
  { id: '30d', label: 'Последние 30 дней' },
  { id: '90d', label: 'Последние 90 дней' },
  { id: 'all', label: 'Всё время' },
];

function statusAccent(status: string): string {
  if (status === 'COMPLETED') {
    return WORKOUT_STATUS_COLOR.COMPLETED;
  }
  if (status === 'PARTIALLY_COMPLETED') {
    return WORKOUT_STATUS_COLOR.PARTIALLY_COMPLETED;
  }
  if (status === 'ABANDONED') {
    return WORKOUT_STATUS_COLOR.ABANDONED;
  }
  return WORKOUT_STATUS_COLOR.PLANNED;
}

function HistoryCard({
  card,
  onOpen,
  onSummary,
  onEdit,
}: {
  card: HistorySessionCard;
  onOpen: () => void;
  onSummary: () => void;
  onEdit: () => void;
}) {
  const { palette } = useResolvedTheme();
  const accent = statusAccent(card.session.status);
  const duration = formatKnownDuration(card.durationSeconds, card.durationKnown);
  const metaParts: string[] = [];
  if (duration) {
    metaParts.push(duration);
  }
  if (card.workingSets > 0) {
    metaParts.push(`${card.workingSets} подходов`);
  }
  const programLine = [card.programName, card.cycleNumber != null ? `цикл ${card.cycleNumber}` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      onPress={onOpen}
      style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={[styles.accent, { backgroundColor: accent }]} />
      <View style={styles.cardBody}>
        <View style={styles.cardTop}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="labelSmall" style={{ color: palette.textMuted }}>
              {formatDisplayDateWithWeekday(card.session.localDate)}
            </Text>
            <Text variant="titleMedium" style={{ color: palette.text }}>
              {card.session.title}
            </Text>
            {programLine ? (
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                {programLine}
              </Text>
            ) : null}
            <Text variant="bodySmall" style={{ color: accent }}>
              {WORKOUT_SESSION_STATUS_LABEL[card.session.status]}
              {card.session.source === 'MANUAL' ? ' · задним числом' : ''}
            </Text>
            {metaParts.length > 0 ? (
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                {metaParts.join(' · ')}
              </Text>
            ) : null}
            {card.activitySummary ? (
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                {card.activitySummary}
              </Text>
            ) : null}
            {card.plannedTotal != null && card.plannedCompleted != null ? (
              <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                {`${card.plannedCompleted} из ${card.plannedTotal} упражнений`}
              </Text>
            ) : null}
          </View>
          <OverflowMenu
            accessibilityLabel="Меню записи"
            items={[
              { key: 'open', title: 'Открыть результаты', onPress: onOpen },
              { key: 'summary', title: 'Итоги', onPress: onSummary },
              { key: 'edit', title: 'Редактировать результаты', onPress: onEdit },
            ]}
          />
        </View>
      </View>
    </Pressable>
  );
}

export default function ProgressScreen() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();
  const [period, setPeriod] = useState<HistoryPeriodFilter>('30d');
  const [programFilter, setProgramFilter] = useState<HistoryProgramFilter>('all');
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [cards, setCards] = useState<HistorySessionCard[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await listHistorySessions(db, { period, programFilter });
      setCards(next);
      setMessage(null);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }, [db, period, programFilter]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const weekStats = useMemo(() => {
    const weekCards = cards.filter((card) => {
      // для шапки — только текущий список; компактные счётчики по загруженным
      return true;
    });
    const count = weekCards.length;
    let duration = 0;
    let known = 0;
    for (const card of weekCards) {
      if (card.durationKnown && card.durationSeconds != null) {
        duration += card.durationSeconds;
        known += 1;
      }
    }
    return {
      count,
      durationLabel:
        known > 0 ? formatKnownDuration(duration, true) : null,
    };
  }, [cards]);

  async function openHistoricalEdit(sessionId: string) {
    try {
      await assertHistoricalEditAllowed(db, sessionId);
      router.push(appHref(`/workout/${sessionId}?mode=historical-edit`));
    } catch (error) {
      Alert.alert('Редактирование недоступно', errorMessage(error));
    }
  }

  const periodLabel =
    PERIOD_OPTIONS.find((option) => option.id === period)?.label ?? 'Период';

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <FlatList
        data={cards}
        keyExtractor={(item) => item.session.id}
        contentContainerStyle={[
          styles.list,
          { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 },
        ]}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <View style={styles.titleRow}>
              <Text variant="headlineSmall" style={{ color: palette.text, flex: 1 }}>
                Прогресс
              </Text>
              <Button
                compact
                mode="text"
                icon="cog-outline"
                onPress={() => router.push('/settings')}>
                {''}
              </Button>
            </View>

            <View style={styles.statsRow}>
              <View
                style={[
                  styles.statCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}>
                <Text variant="labelSmall" style={{ color: palette.textMuted }}>
                  Тренировки в списке
                </Text>
                <Text variant="headlineSmall" style={{ color: palette.text }}>
                  {String(weekStats.count)}
                </Text>
              </View>
              <View
                style={[
                  styles.statCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}>
                <Text variant="labelSmall" style={{ color: palette.textMuted }}>
                  Время тренировок
                </Text>
                <Text variant="headlineSmall" style={{ color: palette.text }}>
                  {weekStats.durationLabel ?? '—'}
                </Text>
              </View>
            </View>

            <View style={styles.filtersRow}>
              <Menu
                visible={periodMenuOpen}
                onDismiss={() => setPeriodMenuOpen(false)}
                anchor={
                  <Button
                    mode="outlined"
                    icon="calendar"
                    onPress={() => setPeriodMenuOpen(true)}
                    style={styles.periodBtn}>
                    {periodLabel}
                  </Button>
                }>
                {PERIOD_OPTIONS.map((option) => (
                  <Menu.Item
                    key={option.id}
                    title={option.label}
                    onPress={() => {
                      setPeriod(option.id);
                      setPeriodMenuOpen(false);
                    }}
                  />
                ))}
              </Menu>
              <Menu
                visible={filterMenuOpen}
                onDismiss={() => setFilterMenuOpen(false)}
                anchor={
                  <Button
                    mode="outlined"
                    icon="filter-variant"
                    onPress={() => setFilterMenuOpen(true)}
                    style={styles.filterBtn}
                    compact>
                    {''}
                  </Button>
                }>
                <Menu.Item
                  title="Все"
                  onPress={() => {
                    setProgramFilter('all');
                    setFilterMenuOpen(false);
                  }}
                />
                <Menu.Item
                  title="Программа"
                  onPress={() => {
                    setProgramFilter('in_program');
                    setFilterMenuOpen(false);
                  }}
                />
                <Menu.Item
                  title="Вне программы"
                  onPress={() => {
                    setProgramFilter('out_of_program');
                    setFilterMenuOpen(false);
                  }}
                />
              </Menu>
            </View>

            <Button
              mode="outlined"
              icon="plus"
              onPress={() => router.push(appHref('/workout/manual'))}>
              Внести тренировку задним числом
            </Button>

            <Text variant="titleMedium" style={{ color: palette.text }}>
              История тренировок
            </Text>
            {message ? (
              <Text variant="bodyMedium" style={{ color: palette.error }}>
                {message}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <Text variant="bodyMedium" style={{ color: palette.textMuted, paddingHorizontal: 4 }}>
            Пока нет завершённых тренировок за выбран период.
          </Text>
        }
        renderItem={({ item }) => (
          <HistoryCard
            card={item}
            onOpen={() => router.push(appHref(`/workout/${item.session.id}`))}
            onSummary={() =>
              router.push(appHref(`/workout/summary/${item.session.id}`))
            }
            onEdit={() => void openHistoricalEdit(item.session.id)}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { gap: 12, paddingHorizontal: 16 },
  headerBlock: { gap: 12, marginBottom: 4 },
  titleRow: { alignItems: 'center', flexDirection: 'row' },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: {
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    gap: 4,
    padding: 12,
  },
  filtersRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  periodBtn: { flex: 1 },
  filterBtn: { minWidth: 48 },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  accent: { width: 4 },
  cardBody: { flex: 1, padding: 12 },
  cardTop: { flexDirection: 'row', gap: 4 },
});
