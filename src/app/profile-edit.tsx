import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Button, Text } from 'react-native-paper';
import { ZodError } from 'zod';

import {
  formatBasicsHeightText,
  formatBasicsWeightText,
  ProfileBasicsFields,
} from '@/components/profile-basics-fields';
import { ProfileGoalsBlock } from '@/components/profile-goals-block';
import { ProfileLimitsFields } from '@/components/profile-limits-fields';
import type {
  EquipmentId,
  GoalId,
  LoadTypeId,
  MuscleGroupId,
} from '@/domain/profile/constants';
import { profileToDraft, type OnboardingDraft } from '@/domain/profile/defaults';
import type { GoalSelection, UserProfile } from '@/domain/profile/schemas';
import { saveProfileChanges } from '@/features/profile/complete-onboarding';
import {
  firstBasicsErrorMessage,
  validateBasicsFields,
  type BasicsFieldErrors,
} from '@/features/profile/validate-basics';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useAppStore } from '@/stores/app-store';

function toggleInList<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function reorderGoals(goals: GoalSelection[]): GoalSelection[] {
  return goals.map((goal, index) => ({ ...goal, priority: index + 1 }));
}

type ProfileEditFormProps = {
  profile: UserProfile;
};

/**
 * Форма монтируется с key от id+updatedAt профиля, поэтому стартовые значения
 * берутся из props один раз и не смешиваются с черновиком мастера.
 */
function ProfileEditForm({ profile }: ProfileEditFormProps) {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const setProfile = useAppStore((state) => state.setProfile);
  const [draft, setDraft] = useState<OnboardingDraft>(() => profileToDraft(profile));
  const [heightText, setHeightText] = useState(() => formatBasicsHeightText(profile.heightCm));
  const [weightText, setWeightText] = useState(() => formatBasicsWeightText(profile.currentWeightKg));
  const [targetWeightText, setTargetWeightText] = useState(() =>
    formatBasicsWeightText(profile.targetWeightKg),
  );
  const [fieldErrors, setFieldErrors] = useState<BasicsFieldErrors>({});
  const [goalsError, setGoalsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savingRef = useRef(false);

  function patchDraft(patch: Partial<OnboardingDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  async function handleSave() {
    if (savingRef.current) {
      return;
    }

    const { errors: nextErrors, values } = validateBasicsFields({
      draft,
      heightText,
      weightText,
      targetWeightText,
    });
    setFieldErrors(nextErrors);

    if (draft.goals.length === 0) {
      setGoalsError('Выберите хотя бы одну цель.');
    } else {
      setGoalsError(null);
    }

    if (Object.keys(nextErrors).length > 0 || draft.goals.length === 0) {
      setError(
        firstBasicsErrorMessage(nextErrors) ??
          (draft.goals.length === 0 ? 'Выберите хотя бы одну цель.' : null),
      );
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const nextDraft: OnboardingDraft = {
        ...draft,
        heightCm: values.heightCm ?? draft.heightCm,
        currentWeightKg: values.currentWeightKg,
        targetWeightKg: values.targetWeightKg,
      };
      const nextProfile = await saveProfileChanges(db, nextDraft, profile);
      setProfile(nextProfile);
      router.back();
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
    <ScrollView
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}>
      <ProfileBasicsFields
        draft={draft}
        heightText={heightText}
        weightText={weightText}
        targetWeightText={targetWeightText}
        errors={fieldErrors}
        onPatchDraft={patchDraft}
        onHeightTextChange={setHeightText}
        onWeightTextChange={setWeightText}
        onTargetWeightTextChange={setTargetWeightText}
        onToggleLoadType={(id: LoadTypeId) =>
          setDraft((current) => ({
            ...current,
            preferredLoadTypes: toggleInList(current.preferredLoadTypes, id),
          }))
        }
      />

      <ProfileGoalsBlock
        goals={draft.goals}
        error={goalsError}
        onToggleGoal={(id: GoalId) =>
          setDraft((current) => {
            const exists = current.goals.find((goal) => goal.id === id);
            const nextGoals = exists
              ? reorderGoals(current.goals.filter((goal) => goal.id !== id))
              : reorderGoals([...current.goals, { id, priority: current.goals.length + 1 }]);
            return { ...current, goals: nextGoals };
          })
        }
      />

      <ProfileLimitsFields
        draft={draft}
        onPatchDraft={patchDraft}
        onTogglePriorityMuscle={(id: MuscleGroupId) =>
          setDraft((current) => ({
            ...current,
            priorityMuscleGroups: toggleInList(current.priorityMuscleGroups, id),
            excludedMuscleGroups: current.excludedMuscleGroups.filter((item) => item !== id),
          }))
        }
        onToggleExcludedMuscle={(id: MuscleGroupId) =>
          setDraft((current) => ({
            ...current,
            excludedMuscleGroups: toggleInList(current.excludedMuscleGroups, id),
            priorityMuscleGroups: current.priorityMuscleGroups.filter((item) => item !== id),
          }))
        }
        onToggleEquipment={(id: EquipmentId) =>
          setDraft((current) => ({
            ...current,
            availableEquipment: toggleInList(current.availableEquipment, id),
          }))
        }
      />

      {error ? (
        <Text variant="bodyMedium" style={{ color: palette.error }}>
          {error}
        </Text>
      ) : null}

      <Button
        mode="contained"
        loading={saving}
        disabled={saving}
        onPress={() => {
          void handleSave();
        }}
        contentStyle={styles.saveContent}>
        Сохранить профиль
      </Button>
    </ScrollView>
  );
}

export default function ProfileEditScreen() {
  const { palette } = useResolvedTheme();
  const profile = useAppStore((state) => state.profile);

  if (!profile) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <Text variant="bodyLarge" style={{ color: palette.textMuted }}>
          Профиль не найден.
        </Text>
      </View>
    );
  }

  return (
    <ProfileEditForm
      key={`${profile.id}:${profile.updatedAt}`}
      profile={profile}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 14,
    padding: 16,
    paddingBottom: 40,
  },
  center: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
  saveContent: {
    minHeight: 48,
  },
});
