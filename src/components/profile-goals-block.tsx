import { Text } from 'react-native-paper';

import { OptionChips } from '@/components/option-chips';
import { GOAL_OPTIONS, type GoalId } from '@/domain/profile/constants';
import type { GoalSelection } from '@/domain/profile/schemas';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type ProfileGoalsBlockProps = {
  goals: GoalSelection[];
  error?: string | null;
  onToggleGoal: (id: GoalId) => void;
};

export function ProfileGoalsBlock({ goals, error, onToggleGoal }: ProfileGoalsBlockProps) {
  const { palette } = useResolvedTheme();
  const selectedIds = goals.map((goal) => goal.id);
  const orderedLabels = goals
    .slice()
    .sort((a, b) => a.priority - b.priority)
    .map((goal) => {
      const label = GOAL_OPTIONS.find((item) => item.id === goal.id)?.label ?? goal.id;
      return `${goal.priority}. ${label}`;
    });

  return (
    <>
      <OptionChips
        title="Цели"
        options={GOAL_OPTIONS}
        selectedIds={selectedIds}
        onToggle={(id) => onToggleGoal(id as GoalId)}
        helperText={error ?? undefined}
      />
      {orderedLabels.length > 0 ? (
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Приоритет:\n${orderedLabels.join('\n')}`}
        </Text>
      ) : null}
    </>
  );
}
