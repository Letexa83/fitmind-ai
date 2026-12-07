import { StyleSheet, View } from 'react-native';
import { Button, IconButton, ProgressBar, Text } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import type { RestTimerView } from '@/features/workout/rest-timer';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { formatDurationHms } from '@/utils/format-duration';

type RestTimerBarProps = {
  view: RestTimerView | null;
  /** Секунды по умолчанию для неактивной панели. */
  defaultSeconds?: number;
  busy?: boolean;
  onPause: () => void;
  onResume: () => void;
  onSkip: () => void;
  onAdjust: (deltaMs: number) => void;
  onManualStart: () => void;
};

export function RestTimerBar({
  view,
  defaultSeconds = 90,
  busy = false,
  onPause,
  onResume,
  onSkip,
  onAdjust,
  onManualStart,
}: RestTimerBarProps) {
  const { palette } = useResolvedTheme();

  if (!view || view.timer.status === 'CANCELLED') {
    return (
      <View
        style={[
          styles.idleRow,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}>
        <View style={styles.idleLeft}>
          <MaterialCommunityIcons name="timer-outline" size={20} color={palette.textMuted} />
          <View style={{ flexShrink: 1 }}>
            <Text variant="titleSmall" style={{ color: palette.text }}>
              Отдых
            </Text>
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              По умолчанию: {defaultSeconds} сек.
            </Text>
          </View>
        </View>
        <Button
          mode="outlined"
          compact
          icon="play-circle-outline"
          disabled={busy}
          onPress={onManualStart}>
          Запустить
        </Button>
      </View>
    );
  }

  const seconds = Math.ceil(view.remainingMs / 1000);
  const duration = Math.max(1, view.timer.durationMs);
  const progress = view.isExpired ? 0 : Math.min(1, view.remainingMs / duration);
  const timeLabel = view.isExpired ? '00:00' : formatDurationHms(seconds);
  const statusLabel = view.isExpired
    ? 'Отдых завершён'
    : view.timer.status === 'PAUSED'
      ? 'Пауза'
      : 'Отдых';

  if (view.isExpired) {
    return (
      <View
        style={[
          styles.idleRow,
          { backgroundColor: palette.card, borderColor: palette.primary },
        ]}>
        <View style={styles.idleLeft}>
          <MaterialCommunityIcons name="check-circle-outline" size={20} color={palette.success} />
          <View style={{ flexShrink: 1 }}>
            <Text variant="titleSmall" style={{ color: palette.text }}>
              Отдых завершён
            </Text>
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              Можно запускать снова
            </Text>
          </View>
        </View>
        <Button
          mode="outlined"
          compact
          icon="play-circle-outline"
          disabled={busy}
          onPress={onManualStart}>
          Запустить
        </Button>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.activeCard,
        { backgroundColor: palette.card, borderColor: palette.primary },
      ]}>
      <View style={styles.activeTop}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="labelLarge" style={{ color: palette.textMuted }}>
            {statusLabel}
          </Text>
          <View style={styles.timeRow}>
            <MaterialCommunityIcons name="timer-outline" size={22} color={palette.primary} />
            <Text style={[styles.timeText, { color: palette.primary }]}>{timeLabel}</Text>
          </View>
        </View>
        <View style={styles.iconActions}>
          {view.timer.status === 'RUNNING' ? (
            <IconButton
              icon="pause"
              mode="contained"
              containerColor={palette.background}
              iconColor={palette.text}
              disabled={busy}
              accessibilityLabel="Пауза отдыха"
              onPress={onPause}
            />
          ) : (
            <IconButton
              icon="play"
              mode="contained"
              containerColor={palette.primary}
              iconColor={palette.onPrimary}
              disabled={busy}
              accessibilityLabel="Продолжить отдых"
              onPress={onResume}
            />
          )}
          <IconButton
            icon="skip-next"
            mode="contained"
            containerColor={palette.background}
            iconColor={palette.text}
            disabled={busy}
            accessibilityLabel="Пропустить отдых"
            onPress={onSkip}
          />
        </View>
      </View>
      <ProgressBar progress={progress} color={palette.primary} style={styles.progress} />
      <View style={styles.adjustRow}>
        <Button
          mode="outlined"
          compact
          style={styles.adjustBtn}
          disabled={busy}
          onPress={() => onAdjust(-15_000)}>
          −15 сек
        </Button>
        <Button
          mode="outlined"
          compact
          style={styles.adjustBtn}
          disabled={busy}
          onPress={() => onAdjust(15_000)}>
          +15 сек
        </Button>
        <Button
          mode="outlined"
          compact
          style={styles.adjustBtn}
          disabled={busy}
          onPress={() => onAdjust(30_000)}>
          +30 сек
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  idleRow: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  idleLeft: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    gap: 10,
  },
  activeCard: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  activeTop: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  timeRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  timeText: {
    fontSize: 28,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  iconActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progress: {
    borderRadius: 2,
    height: 4,
  },
  adjustRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  adjustBtn: {
    flexGrow: 1,
    minWidth: 88,
  },
});
