import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { EntityPhotoThumb } from '@/components/entity-photo-thumb';
import type { EntityPhotoThumbInfo } from '@/database/repositories/photo-thumbs-repository';
import { primaryMuscleLabels, type ExercisePickerRow } from '@/features/exercises/exercise-filter';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type ExercisePickerRowCardProps = {
  row: ExercisePickerRow;
  thumb?: EntityPhotoThumbInfo;
  mode: 'browse' | 'single' | 'multi';
  selected: boolean;
  onPress: () => void;
};

export function ExercisePickerRowCard({
  row,
  thumb,
  mode,
  selected,
  onPress,
}: ExercisePickerRowCardProps) {
  const { palette } = useResolvedTheme();
  const { exercise, primaryEquipmentLabel } = row;
  const muscles = primaryMuscleLabels(exercise);
  const detail = [muscles, primaryEquipmentLabel].filter(Boolean).join(' • ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.row,
        {
          backgroundColor: palette.card,
          borderColor: selected && mode !== 'browse' ? palette.primary : palette.border,
        },
      ]}>
      <EntityPhotoThumb
        relativePath={thumb?.relativePath ?? null}
        photoCount={thumb?.photoCount ?? 0}
        iconKey={exercise.iconKey}
        size="compact"
      />
      <View style={styles.meta}>
        <Text variant="titleSmall" style={{ color: palette.text }} numberOfLines={2}>
          {exercise.name}
        </Text>
        {detail ? (
          <Text variant="bodySmall" style={{ color: palette.textMuted }} numberOfLines={2}>
            {detail}
            {exercise.isArchived ? ' · архив' : ''}
          </Text>
        ) : null}
      </View>
      {mode === 'multi' ? (
        <View
          style={[
            styles.check,
            {
              backgroundColor: selected ? palette.primary : 'transparent',
              borderColor: selected ? palette.primary : palette.border,
            },
          ]}>
          {selected ? (
            <MaterialCommunityIcons name="check" size={16} color={palette.onPrimary} />
          ) : null}
        </View>
      ) : null}
      {mode === 'single' ? (
        <MaterialCommunityIcons name="chevron-right" size={22} color={palette.textMuted} />
      ) : null}
      {mode === 'browse' && exercise.isFavorite ? (
        <MaterialCommunityIcons name="star" size={18} color={palette.warning} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    minHeight: 68,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  meta: { flex: 1, gap: 2, minWidth: 0 },
  check: {
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 2,
    height: 24,
    justifyContent: 'center',
    width: 24,
  },
});
