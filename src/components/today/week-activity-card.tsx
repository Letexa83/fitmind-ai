import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import type { WeekActivitySummary } from '@/features/today/week-activity-summary';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type WeekActivityCardProps = {
  summary: WeekActivitySummary;
  onGoToPlanning: () => void;
};

export function WeekActivityCard({ summary, onGoToPlanning }: WeekActivityCardProps) {
  const { palette } = useResolvedTheme();
  const hasSchedule = summary.hasSchedule;
  const mainValue = hasSchedule
    ? `${summary.scheduledDoneCount} / ${summary.scheduledActiveCount}`
    : String(summary.factSessionCount);
  const mainCaption = hasSchedule ? 'Проведено по плану' : 'Проведено тренировок';
  const planPercent =
    hasSchedule && summary.scheduledActiveCount > 0
      ? Math.min(
          100,
          Math.round((summary.scheduledDoneCount / summary.scheduledActiveCount) * 100),
        )
      : null;

  return (
    <View
      style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <Text variant="titleMedium" style={{ color: palette.text }}>
        Тренировки за неделю
      </Text>
      <Text variant="displaySmall" style={{ color: palette.text, fontWeight: '700' }}>
        {mainValue}
      </Text>
      <Text variant="bodySmall" style={{ color: palette.textMuted }}>
        {mainCaption}
      </Text>

      {planPercent != null ? (
        <View style={[styles.track, { backgroundColor: palette.border }]}>
          <View
            style={[
              styles.fill,
              { backgroundColor: palette.success, width: `${planPercent}%` },
            ]}
          />
        </View>
      ) : null}

      {hasSchedule ? (
        <View style={styles.footer}>
          {summary.freeOrManualCount > 0 ? (
            <Text variant="bodySmall" style={{ color: palette.text }}>
              {`Свободных: ${summary.freeOrManualCount}`}
            </Text>
          ) : null}
          <Text variant="bodySmall" style={{ color: palette.text }}>
            {`Всего проведено: ${summary.factSessionCount}`}
          </Text>
          {summary.scheduledFullyDoneCount > 0 || summary.scheduledPartiallyDoneCount > 0 ? (
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {`Полностью: ${summary.scheduledFullyDoneCount} · частично: ${summary.scheduledPartiallyDoneCount}`}
            </Text>
          ) : null}
          {summary.personalGoal != null && summary.personalGoal > 0 ? (
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {`Личная цель: ${summary.personalGoal}`}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={[styles.footer, styles.footerDivider, { borderTopColor: palette.border }]}>
          {summary.schedulePresence === 'all_cancelled_or_missed' ? (
            <>
              <Text variant="bodySmall" style={{ color: palette.warning }}>
                Все назначения недели отменены или пропущены
              </Text>
              <Pressable onPress={onGoToPlanning} accessibilityRole="link">
                <Text variant="labelLarge" style={{ color: palette.primary }}>
                  Перейти к планированию
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text variant="bodySmall" style={{ color: palette.warning }}>
                Неделя не спланирована
              </Text>
              <Pressable onPress={onGoToPlanning} accessibilityRole="link">
                <Text variant="labelLarge" style={{ color: palette.primary }}>
                  Перейти к планированию
                </Text>
              </Pressable>
            </>
          )}
          {summary.personalGoal != null && summary.personalGoal > 0 ? (
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {`Личная цель: ${summary.personalGoal}`}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
    padding: 14,
  },
  track: {
    borderRadius: 999,
    height: 8,
    marginTop: 4,
    overflow: 'hidden',
  },
  fill: { height: '100%' },
  footer: { gap: 4, marginTop: 4 },
  footerDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
  },
});
