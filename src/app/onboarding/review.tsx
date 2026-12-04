import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Text } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';
import { ZodError } from 'zod';

import { WizardScaffold } from '@/components/wizard-scaffold';
import {
  EQUIPMENT_OPTIONS,
  EXPERIENCE_OPTIONS,
  GOAL_OPTIONS,
  LOAD_TYPE_OPTIONS,
  MUSCLE_GROUP_OPTIONS,
  SEX_OPTIONS,
} from '@/domain/profile/constants';
import { completeOnboarding } from '@/features/profile/complete-onboarding';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useAppStore } from '@/stores/app-store';
import { useOnboardingStore } from '@/stores/onboarding-store';
import { formatHeightCm, formatWeightKg } from '@/utils/number-input';

function labelOf<T extends { id: string; label: string }>(
  options: readonly T[],
  id: string,
): string {
  return options.find((item) => item.id === id)?.label ?? id;
}

function labelsOf<T extends { id: string; label: string }>(
  options: readonly T[],
  ids: readonly string[],
): string {
  if (ids.length === 0) {
    return 'не указано';
  }
  return ids.map((id) => labelOf(options, id)).join(', ');
}

export default function OnboardingReviewScreen() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const draft = useOnboardingStore((state) => state.draft);
  const setProfile = useAppStore((state) => state.setProfile);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savingRef = useRef(false);

  async function handleSave() {
    if (savingRef.current) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);

    try {
      const profile = await completeOnboarding(db, draft);
      setProfile(profile);
      router.replace('/(tabs)');
    } catch (saveError) {
      if (saveError instanceof ZodError) {
        setError(saveError.issues[0]?.message ?? 'Проверьте введённые данные.');
      } else if (saveError instanceof Error) {
        setError(saveError.message);
      } else {
        setError('Не удалось сохранить профиль.');
      }
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <WizardScaffold
      step={5}
      totalSteps={5}
      title="Проверка"
      subtitle="Если всё верно, сохраним профиль в локальную базу на телефоне."
      onBack={saving ? undefined : () => router.back()}
      onNext={() => {
        void handleSave();
      }}
      nextLabel="Сохранить"
      nextDisabled={saving}
      loading={saving}>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Возраст: ${draft.age}`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Рост: ${formatHeightCm(draft.heightCm)} см`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Вес: ${draft.currentWeightKg === null ? 'не указан' : formatWeightKg(draft.currentWeightKg)} кг`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Целевой вес: ${draft.targetWeightKg === null ? 'не указан' : `${formatWeightKg(draft.targetWeightKg)} кг`}`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Пол: ${labelOf(SEX_OPTIONS, draft.sex)}`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Стаж: ${labelOf(EXPERIENCE_OPTIONS, draft.experienceLevel)}`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Тренировок в неделю: ${draft.workoutsPerWeek}`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Продолжительность: ${draft.preferredDurationMinutes} мин`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Цели: ${draft.goals
            .slice()
            .sort((a, b) => a.priority - b.priority)
            .map((goal) => `${goal.priority}. ${labelOf(GOAL_OPTIONS, goal.id)}`)
            .join('; ')}`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Нагрузка: ${labelsOf(LOAD_TYPE_OPTIONS, draft.preferredLoadTypes)}`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Приоритетные мышцы: ${labelsOf(MUSCLE_GROUP_OPTIONS, draft.priorityMuscleGroups)}`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Исключаемые мышцы: ${labelsOf(MUSCLE_GROUP_OPTIONS, draft.excludedMuscleGroups)}`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Оборудование: ${labelsOf(EQUIPMENT_OPTIONS, draft.availableEquipment)}`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Нежелательные упражнения: ${draft.unwantedExercises ?? 'не указано'}`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Ограничения: ${draft.loadRestrictions ?? 'не указано'}`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Восстановление: ${draft.recoveryNotes ?? 'не указано'}`}
        </Text>
        <Text variant="bodyLarge" style={{ color: palette.text }}>
          {`Комментарии для ИИ: ${draft.aiComments ?? 'не указано'}`}
        </Text>
      </View>

      {error ? (
        <Text variant="bodyMedium" style={{ color: palette.error }}>
          {error}
        </Text>
      ) : null}
    </WizardScaffold>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 16,
  },
});
