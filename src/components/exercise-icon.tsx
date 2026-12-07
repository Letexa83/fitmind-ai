import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import {
  getExerciseIconDefinition,
  type ExerciseIconGlyph,
} from '@/domain/icons/exercise-icon-registry';

type ExerciseIconProps = {
  iconKey?: string | null;
  size?: number;
  color: string;
  accessibilityLabel?: string;
};

export function ExerciseIcon({
  iconKey,
  size = 22,
  color,
  accessibilityLabel,
}: ExerciseIconProps) {
  const definition = getExerciseIconDefinition(iconKey);
  const name = definition.glyph as ExerciseIconGlyph;
  return (
    <MaterialCommunityIcons
      accessibilityLabel={accessibilityLabel ?? definition.label}
      name={name}
      size={size}
      color={color}
    />
  );
}
