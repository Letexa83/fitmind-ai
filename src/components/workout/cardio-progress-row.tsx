import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import {
  buildCardioCompletionProgress,
  formatCardioProgressLine,
} from '@/domain/workout/cardio-completion';
import type { CardioActualParams } from '@/domain/workout/cardio-params';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type CardioProgressRowProps = {
  planParamsJson: string;
  actual: CardioActualParams;
};

/** Компактная строка План / Факт / % и шкала (cap 100%). */
export function CardioProgressRow({ planParamsJson, actual }: CardioProgressRowProps) {
  const { palette } = useResolvedTheme();
  const progress = buildCardioCompletionProgress({ planParamsJson, actual });
  const line = formatCardioProgressLine(progress);
  if (!line || progress.primaryMetric === 'none') {
    return null;
  }
  const fill =
    progress.completionPercent == null
      ? 0
      : Math.max(0, Math.min(100, progress.completionPercent));

  return (
    <View style={styles.wrap}>
      <Text variant="bodySmall" style={{ color: palette.text }}>
        {line}
      </Text>
      <View style={[styles.track, { backgroundColor: palette.border }]}>
        <View
          style={[
            styles.fill,
            { width: `${fill}%`, backgroundColor: palette.primary },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  track: { borderRadius: 2, height: 4, overflow: 'hidden' },
  fill: { height: 4 },
});
