import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import {
  WORKOUT_STATUS_COLOR,
  WORKOUT_STATUS_ICON,
  WORKOUT_STATUS_LABEL,
  type UserFacingWorkoutStatus,
} from '@/theme/workout-status';

type WorkoutStatusRowProps = {
  status: UserFacingWorkoutStatus;
  note?: string | null;
};

/** Текст статуса + компактная иконка (цветная полоска — у карточки). */
export function WorkoutStatusRow({ status, note }: WorkoutStatusRowProps) {
  const color = WORKOUT_STATUS_COLOR[status];

  return (
    <View style={styles.row}>
      <MaterialCommunityIcons
        name={WORKOUT_STATUS_ICON[status] as keyof typeof MaterialCommunityIcons.glyphMap}
        size={16}
        color={color}
      />
      <Text variant="bodySmall" style={{ color, flexShrink: 1 }}>
        {note ? `${WORKOUT_STATUS_LABEL[status]} · ${note}` : WORKOUT_STATUS_LABEL[status]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
});
