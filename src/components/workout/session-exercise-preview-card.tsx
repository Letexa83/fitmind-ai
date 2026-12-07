import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import {
  EXERCISE_STATUS_COLOR,
  EXERCISE_STATUS_ICON,
  EXERCISE_STATUS_LABEL,
  type UserFacingExerciseStatus,
} from '@/theme/workout-item-status';

type SessionExercisePreviewCardProps = {
  title: string;
  subtitle: string;
  status: UserFacingExerciseStatus;
  onPress: () => void;
};

export function SessionExercisePreviewCard({
  title,
  subtitle,
  status,
  onPress,
}: SessionExercisePreviewCardProps) {
  const { palette } = useResolvedTheme();
  const color = EXERCISE_STATUS_COLOR[status];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${EXERCISE_STATUS_LABEL[status]}`}
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}>
      <View style={[styles.strip, { backgroundColor: color }]} />
      <MaterialCommunityIcons
        name={EXERCISE_STATUS_ICON[status] as keyof typeof MaterialCommunityIcons.glyphMap}
        size={22}
        color={color}
        style={styles.icon}
      />
      <View style={styles.text}>
        <Text variant="titleSmall" style={{ color: palette.text }} numberOfLines={2}>
          {title}
        </Text>
        <Text variant="bodySmall" style={{ color }} numberOfLines={1}>
          {EXERCISE_STATUS_LABEL[status]}
        </Text>
        <Text variant="bodySmall" style={{ color: palette.textMuted }} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={22} color={palette.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    minHeight: 64,
    overflow: 'hidden',
    paddingRight: 10,
    paddingVertical: 10,
  },
  strip: {
    alignSelf: 'stretch',
    width: 4,
  },
  icon: {
    marginLeft: 4,
  },
  text: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
});
