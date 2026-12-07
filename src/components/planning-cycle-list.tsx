import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button, SegmentedButtons, Text } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { CyclePlanDialog } from '@/components/cycle-plan-dialog';
import { OverflowMenu } from '@/components/ui/overflow-menu';
import { PLANNING_CYCLE_STATUS_LABEL } from '@/domain/planning/constants';
import {
  assessCycleDeletion,
  deleteCycleCompletely,
  listCycleStatsForProgram,
  unpublishCycle,
  type CycleStats,
} from '@/features/planning/cycle-admin';
import { formatCyclePeriodTitle } from '@/features/planning/cycle-label';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useCalendarUiStore } from '@/stores/calendar-ui-store';
import { errorMessage } from '@/utils/error-message';

type PlanningCycleListProps = {
  programId: string;
  reloadToken?: number;
  onChanged?: () => void;
  onPlanCycle?: () => void;
};

export function PlanningCycleList({
  programId,
  reloadToken = 0,
  onChanged,
  onPlanCycle,
}: PlanningCycleListProps) {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [rows, setRows] = useState<CycleStats[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [planProgramId, setPlanProgramId] = useState<string | null>(null);
  const [editCycleId, setEditCycleId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setRows(await listCycleStatsForProgram(db, programId));
  }, [db, programId]);

  useFocusEffect(
    useCallback(() => {
      // Явная зависимость от reloadToken: после публикации цикла список
      // перечитывается, даже если вкладка уже в фокусе.
      void reloadToken;
      void load().catch((error: unknown) => setMessage(errorMessage(error)));
    }, [load, reloadToken]),
  );

  const visible = rows.filter((row) => {
    const archived =
      row.cycle.status === 'ADMIN_CANCELLED' ||
      row.cycle.status === 'TERMINATED_EARLY' ||
      row.cycle.status === 'COMPLETED_PERIOD';
    return showArchived ? archived : !archived;
  });

  function openCalendar(row: CycleStats) {
    useCalendarUiStore.getState().openWithFilter({
      programId,
      planningCycleId: row.cycle.id,
      selectedDate: row.firstWorkoutDate,
    });
    router.push('/calendar');
  }

  async function removeCycle(cycleId: string) {
    setBusy(true);
    try {
      const assessment = await assessCycleDeletion(db, cycleId);
      if (!assessment.canDelete) {
        Alert.alert(
          'Удаление недоступно',
          `${assessment.reasons.join(' ')}\nМожно снять цикл с публикации.`,
        );
        return;
      }
      Alert.alert(
        'Удалить цикл?',
        `Будут удалены технические слоты: ${assessment.workoutCount}. Программа и другие циклы сохранятся.`,
        [
          { text: 'Отмена', style: 'cancel' },
          {
            text: 'Удалить',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                const result = await deleteCycleCompletely(db, cycleId);
                setMessage(`Цикл удалён. Слотов: ${result.deletedWorkouts}.`);
                await load();
                onChanged?.();
              })();
            },
          },
        ],
      );
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function canContinue(status: CycleStats['cycle']['status']): boolean {
    return status === 'CURRENT' || status === 'PLANNED' || status === 'COMPLETED_PERIOD';
  }

  return (
    <View style={styles.block}>
      <View style={styles.headerRow}>
        <Text variant="titleSmall" style={{ color: palette.text, flex: 1 }}>
          Тренировочные циклы
        </Text>
      </View>
      <SegmentedButtons
        value={showArchived ? 'archive' : 'active'}
        onValueChange={(value) => setShowArchived(value === 'archive')}
        buttons={[
          { value: 'active', label: 'Текущие' },
          { value: 'archive', label: 'Архив' },
        ]}
      />
      {message ? (
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          {message}
        </Text>
      ) : null}
      {visible.length === 0 ? (
        <View style={styles.empty}>
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            {showArchived
              ? 'Нет архивных или завершённых циклов.'
              : 'Пока нет опубликованных циклов.'}
          </Text>
          {!showArchived ? (
            <Button
              mode="contained"
              icon="calendar-plus"
              contentStyle={styles.hit}
              onPress={() => {
                if (onPlanCycle) {
                  onPlanCycle();
                  return;
                }
                setEditCycleId(null);
                setPlanProgramId(programId);
              }}>
              Запланировать цикл
            </Button>
          ) : null}
        </View>
      ) : null}
      {visible.map((row) => (
        <View
          key={row.cycle.id}
          style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <View style={styles.cardHeader}>
            <View style={styles.cardHeaderText}>
              <Text variant="titleSmall" style={{ color: palette.text }}>
                {formatCyclePeriodTitle(row.cycle)}
              </Text>
              <Text variant="labelMedium" style={{ color: palette.primary }}>
                {PLANNING_CYCLE_STATUS_LABEL[row.cycle.status]}
              </Text>
            </View>
            <OverflowMenu
              accessibilityLabel={`Действия: ${formatCyclePeriodTitle(row.cycle)}`}
              items={[
                ...(canContinue(row.cycle.status)
                  ? [
                      {
                        key: 'continue',
                        title: 'Продолжить',
                        onPress: () => {
                          setEditCycleId(null);
                          setPlanProgramId(programId);
                        },
                      },
                    ]
                  : []),
                {
                  key: 'reschedule',
                  title: 'Перепланировать цикл',
                  onPress: () => {
                    setEditCycleId(row.cycle.id);
                    setPlanProgramId(programId);
                  },
                },
                {
                  key: 'unpublish',
                  title: 'Снять с публикации',
                  onPress: () => {
                    void unpublishCycle(db, row.cycle.id)
                      .then(async (result) => {
                        setMessage(`Цикл снят с публикации. Исключено: ${result.excludedCount}.`);
                        await load();
                        onChanged?.();
                      })
                      .catch((error: unknown) => setMessage(errorMessage(error)));
                  },
                },
                {
                  key: 'history',
                  title: 'Просмотреть историю',
                  onPress: () => openCalendar(row),
                },
                {
                  key: 'delete',
                  title: 'Удалить цикл',
                  destructive: true,
                  onPress: () => {
                    void removeCycle(row.cycle.id);
                  },
                },
              ]}
            />
          </View>

          <View style={styles.metrics}>
            <Metric label="План" value={String(row.upcomingPlanned)} />
            <Metric label="Отмены" value={String(row.cancelled)} />
            <Metric label="Переносы" value={String(row.rescheduled)} />
          </View>

          <Button
            mode="outlined"
            compact
            icon="calendar-month"
            disabled={busy}
            contentStyle={styles.hit}
            onPress={() => openCalendar(row)}>
            Календарь
          </Button>
        </View>
      ))}

      {!showArchived && visible.length > 0 ? (
        <Button
          mode="outlined"
          icon="calendar-plus"
          contentStyle={styles.hit}
          onPress={() => {
            if (onPlanCycle) {
              onPlanCycle();
              return;
            }
            setEditCycleId(null);
            setPlanProgramId(programId);
          }}>
          Запланировать цикл
        </Button>
      ) : null}

      <CyclePlanDialog
        visible={planProgramId !== null}
        programId={planProgramId}
        editExistingCycleId={editCycleId}
        onDismiss={() => {
          setPlanProgramId(null);
          setEditCycleId(null);
        }}
        onApplied={(text) => {
          setMessage(text);
          void load();
          onChanged?.();
        }}
      />
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  const { palette } = useResolvedTheme();
  return (
    <View style={styles.metric}>
      <Text variant="titleSmall" style={{ color: palette.text }}>
        {value}
      </Text>
      <Text variant="labelSmall" style={{ color: palette.textMuted }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 10,
  },
  headerRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  empty: {
    gap: 10,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
    padding: 12,
  },
  cardHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
  },
  cardHeaderText: {
    flex: 1,
    gap: 2,
  },
  metrics: {
    flexDirection: 'row',
    gap: 12,
  },
  metric: {
    minWidth: 64,
  },
  hit: {
    minHeight: 48,
  },
});
