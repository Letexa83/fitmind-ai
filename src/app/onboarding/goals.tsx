import { useState } from 'react';
import { router } from 'expo-router';

import { ProfileGoalsBlock } from '@/components/profile-goals-block';
import { WizardScaffold } from '@/components/wizard-scaffold';
import type { GoalId } from '@/domain/profile/constants';
import { useOnboardingStore } from '@/stores/onboarding-store';

export default function OnboardingGoalsScreen() {
  const draft = useOnboardingStore((state) => state.draft);
  const toggleGoal = useOnboardingStore((state) => state.toggleGoal);
  const [error, setError] = useState<string | null>(null);

  return (
    <WizardScaffold
      step={3}
      totalSteps={5}
      title="Цели тренировок"
      subtitle="Можно выбрать несколько целей. Порядок выбора задаёт приоритет."
      onBack={() => router.back()}
      onNext={() => {
        if (draft.goals.length === 0) {
          setError('Выберите хотя бы одну цель.');
          return;
        }
        setError(null);
        router.push('/onboarding/limits');
      }}>
      <ProfileGoalsBlock
        goals={draft.goals}
        error={error}
        onToggleGoal={(id: GoalId) => toggleGoal(id)}
      />
    </WizardScaffold>
  );
}
