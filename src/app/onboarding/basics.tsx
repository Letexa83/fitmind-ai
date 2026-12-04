import { useState } from 'react';
import { router } from 'expo-router';

import {
  formatBasicsHeightText,
  formatBasicsWeightText,
  ProfileBasicsFields,
} from '@/components/profile-basics-fields';
import { WizardScaffold } from '@/components/wizard-scaffold';
import type { LoadTypeId } from '@/domain/profile/constants';
import {
  validateBasicsFields,
  type BasicsFieldErrors,
} from '@/features/profile/validate-basics';
import { useOnboardingStore } from '@/stores/onboarding-store';

export default function OnboardingBasicsScreen() {
  const draft = useOnboardingStore((state) => state.draft);
  const patchDraft = useOnboardingStore((state) => state.patchDraft);
  const toggleLoadType = useOnboardingStore((state) => state.toggleLoadType);
  const [errors, setErrors] = useState<BasicsFieldErrors>({});
  const [heightText, setHeightText] = useState(formatBasicsHeightText(draft.heightCm));
  const [weightText, setWeightText] = useState(formatBasicsWeightText(draft.currentWeightKg));
  const [targetWeightText, setTargetWeightText] = useState(
    formatBasicsWeightText(draft.targetWeightKg),
  );

  function validateAndNext() {
    const { errors: nextErrors, values } = validateBasicsFields({
      draft,
      heightText,
      weightText,
      targetWeightText,
    });

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    patchDraft({
      heightCm: values.heightCm ?? draft.heightCm,
      currentWeightKg: values.currentWeightKg,
      targetWeightKg: values.targetWeightKg,
    });

    if (values.heightCm !== null) {
      setHeightText(formatBasicsHeightText(values.heightCm));
    }
    if (values.currentWeightKg !== null) {
      setWeightText(formatBasicsWeightText(values.currentWeightKg));
    }
    if (values.targetWeightKg !== null) {
      setTargetWeightText(formatBasicsWeightText(values.targetWeightKg));
    }

    router.push('/onboarding/goals');
  }

  return (
    <WizardScaffold
      step={2}
      totalSteps={5}
      title="Основные параметры"
      subtitle="Стартовые значения можно менять. Вес нужно указать обязательно."
      onBack={() => router.back()}
      onNext={validateAndNext}>
      <ProfileBasicsFields
        draft={draft}
        heightText={heightText}
        weightText={weightText}
        targetWeightText={targetWeightText}
        errors={errors}
        onPatchDraft={patchDraft}
        onHeightTextChange={setHeightText}
        onWeightTextChange={setWeightText}
        onTargetWeightTextChange={setTargetWeightText}
        onToggleLoadType={(id: LoadTypeId) => toggleLoadType(id)}
      />
    </WizardScaffold>
  );
}
