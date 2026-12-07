import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { OverflowMenu, type OverflowMenuItem } from '@/components/ui/overflow-menu';
import { WorkoutStatusRow } from '@/components/workout-status-row';
import type { SessionCardMetrics } from '@/features/workout/session-card-metrics';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import {
  ACTIVE_WORKOUT_BORDER_COLOR,
  WORKOUT_STATUS_COLOR,
  type UserFacingWorkoutStatus,
} from '@/theme/workout-status';
import { formatDurationHms } from '@/utils/format-duration';

export type WorkoutCardProps = {
  title: string;
  subtitle?: string | null;
  userStatus: UserFacingWorkoutStatus;
  statusNote?: string | null;
  metrics?: SessionCardMetrics | null;
  onPress: () => void;
  menuItems: readonly OverflowMenuItem[];
  accessibilityLabel?: string;
};

export function WorkoutCard({
  title,
  subtitle,
  userStatus,
  statusNote,
  metrics,
  onPress,
  menuItems,
  accessibilityLabel,
}: WorkoutCardProps) {
  const { palette } = useResolvedTheme();
  const statusColor = WORKOUT_STATUS_COLOR[userStatus];
  const isActive = userStatus === 'IN_PROGRESS' || userStatus === 'PAUSED';
  const showMetrics = Boolean(metrics);
  const durationLabel = formatDurationHms(metrics?.durationSeconds ?? 0);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.card,
          borderColor: isActive ? ACTIVE_WORKOUT_BORDER_COLOR : palette.border,
          borderWidth: isActive ? 1.5 : 1,
        },
      ]}>
      <View style={styles.topRow}>
        <View style={[styles.accent, { backgroundColor: statusColor }]} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? title}
          onPress={onPress}
          style={styles.info}>
          <Text variant="titleSmall" style={{ color: palette.text }} numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="bodySmall" style={{ color: palette.textMuted }} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
          <WorkoutStatusRow status={userStatus} note={statusNote} />
          {showMetrics && metrics ? (
            <View style={styles.metrics}>
              {isActive ? (
                <Text variant="labelSmall" style={{ color: palette.textMuted }}>
                  {`${durationLabel} · упр. ${metrics.completedExerciseCount} · подх. ${metrics.confirmedStrengthSets}`}
                </Text>
              ) : null}
              {metrics.activitySummary ? (
                <Text variant="labelSmall" style={{ color: palette.textMuted }} numberOfLines={2}>
                  {metrics.activitySummary}
                </Text>
              ) : null}
              {metrics.plannedExerciseCount != null && metrics.plannedCompletedCount != null ? (
                <Text variant="labelSmall" style={{ color: palette.textMuted }}>
                  {`План: ${metrics.plannedCompletedCount}/${metrics.plannedExerciseCount}`}
                </Text>
              ) : null}
            </View>
          ) : null}
        </Pressable>
        <OverflowMenu accessibilityLabel={`Действия: ${title}`} items={menuItems} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    paddingVertical: 10,
    paddingRight: 4,
    paddingLeft: 10,
  },
  topRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
  },
  accent: {
    borderRadius: 2,
    marginTop: 4,
    minHeight: 44,
    width: 4,
  },
  info: {
    flex: 1,
    gap: 2,
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 2,
  },
  metrics: {
    gap: 1,
    marginTop: 2,
  },
});
