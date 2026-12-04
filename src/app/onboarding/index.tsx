import { Redirect, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { WizardScaffold } from '@/components/wizard-scaffold';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useAppStore } from '@/stores/app-store';
import { useOnboardingStore } from '@/stores/onboarding-store';

export default function OnboardingWelcomeScreen() {
  const { palette } = useResolvedTheme();
  const hasProfile = useAppStore((state) => state.hasProfile);
  const resetDraft = useOnboardingStore((state) => state.resetDraft);

  if (hasProfile) {
    return <Redirect href="/" />;
  }

  return (
    <WizardScaffold
      step={1}
      totalSteps={5}
      title="Добро пожаловать в FitMind AI"
      subtitle="Сначала заполним профиль. Все данные остаются только на этом телефоне."
      nextLabel="Начать"
      onNext={() => {
        resetDraft();
        router.push('/onboarding/basics');
      }}>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          Мастер предложит стартовые значения из технического задания. Их можно сразу изменить.
        </Text>
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Интернет для этого шага не нужен. База данных создаётся локально на устройстве.
        </Text>
      </View>
    </WizardScaffold>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
});
