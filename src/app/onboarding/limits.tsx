import { router } from 'expo-router';

import { ProfileLimitsFields } from '@/components/profile-limits-fields';
import { WizardScaffold } from '@/components/wizard-scaffold';
import type { EquipmentId, MuscleGroupId } from '@/domain/profile/constants';
import { useOnboardingStore } from '@/stores/onboarding-store';

export default function OnboardingLimitsScreen() {
  const draft = useOnboardingStore((state) => state.draft);
  const patchDraft = useOnboardingStore((state) => state.patchDraft);
  const togglePriorityMuscle = useOnboardingStore((state) => state.togglePriorityMuscle);
  const toggleExcludedMuscle = useOnboardingStore((state) => state.toggleExcludedMuscle);
  const toggleEquipment = useOnboardingStore((state) => state.toggleEquipment);

  return (
    <WizardScaffold
      step={4}
      totalSteps={5}
      title="Ограничения и предпочтения"
      subtitle="Эти сведения позже будут передаваться ИИ-тренеру только с вашего согласия."
      onBack={() => router.back()}
      onNext={() => router.push('/onboarding/review')}>
      <ProfileLimitsFields
        draft={draft}
        onPatchDraft={patchDraft}
        onTogglePriorityMuscle={(id: MuscleGroupId) => togglePriorityMuscle(id)}
        onToggleExcludedMuscle={(id: MuscleGroupId) => toggleExcludedMuscle(id)}
        onToggleEquipment={(id: EquipmentId) => toggleEquipment(id)}
      />
    </WizardScaffold>
  );
}
