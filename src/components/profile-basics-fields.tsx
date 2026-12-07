import { FormField } from '@/components/form-field';
import { OptionChips } from '@/components/option-chips';
import {
  EXPERIENCE_OPTIONS,
  LOAD_TYPE_OPTIONS,
  SEX_OPTIONS,
  type ExperienceLevel,
  type LoadTypeId,
  type SexOption,
} from '@/domain/profile/constants';
import type { OnboardingDraft } from '@/domain/profile/defaults';
import type { BasicsFieldErrors } from '@/features/profile/validate-basics';
import {
  formatHeightCm,
  formatWeightKg,
  parseHeightCmInput,
  parseWeightKgInput,
  sanitizeDecimalText,
  sanitizeWeightText,
} from '@/utils/number-input';

type ProfileBasicsFieldsProps = {
  draft: OnboardingDraft;
  heightText: string;
  weightText: string;
  targetWeightText: string;
  errors?: BasicsFieldErrors;
  onPatchDraft: (patch: Partial<OnboardingDraft>) => void;
  onHeightTextChange: (value: string) => void;
  onWeightTextChange: (value: string) => void;
  onTargetWeightTextChange: (value: string) => void;
  onToggleLoadType: (id: LoadTypeId) => void;
};

export function ProfileBasicsFields({
  draft,
  heightText,
  weightText,
  targetWeightText,
  errors = {},
  onPatchDraft,
  onHeightTextChange,
  onWeightTextChange,
  onTargetWeightTextChange,
  onToggleLoadType,
}: ProfileBasicsFieldsProps) {
  return (
    <>
      <FormField
        label="Имя"
        value={draft.displayName ?? ''}
        placeholder="Как к вам обращаться"
        helperText="Необязательно. Если указать — появится приветствие на экране «Сегодня»."
        error={errors.displayName}
        autoCapitalize="words"
        onChangeText={(value) =>
          onPatchDraft({ displayName: value.length === 0 ? null : value })
        }
      />
      <FormField
        label="Возраст"
        value={String(draft.age || '')}
        keyboardType="numeric"
        error={errors.age}
        onChangeText={(value) => onPatchDraft({ age: Number(value.replace(/\D/g, '')) || 0 })}
      />
      <FormField
        label="Рост, см"
        value={heightText}
        keyboardType="decimal"
        placeholder="Например, 180,5"
        helperText="Можно ввести дробь: 180.5 → сохранится как 180,5"
        error={errors.heightCm}
        onChangeText={(value) => {
          const next = sanitizeDecimalText(value, 1);
          onHeightTextChange(next);
          onPatchDraft({ heightCm: parseHeightCmInput(next) ?? 0 });
        }}
      />
      <FormField
        label="Текущий вес, кг"
        value={weightText}
        keyboardType="decimal"
        placeholder="Например, 98,4"
        helperText="На цифровой клавиатуре нажмите точку: 98.4 → сохранится как 98,4"
        error={errors.currentWeightKg}
        onChangeText={(value) => {
          const next = sanitizeWeightText(value);
          onWeightTextChange(next);
          onPatchDraft({ currentWeightKg: parseWeightKgInput(next) });
        }}
      />
      <FormField
        label="Целевой вес, кг (необязательно)"
        value={targetWeightText}
        keyboardType="decimal"
        placeholder="Например, 90,0"
        helperText="На цифровой клавиатуре нажмите точку: 90.0 → сохранится как 90,0"
        error={errors.targetWeightKg}
        onChangeText={(value) => {
          const next = sanitizeWeightText(value);
          onTargetWeightTextChange(next);
          onPatchDraft({ targetWeightKg: parseWeightKgInput(next) });
        }}
      />

      <OptionChips
        title="Пол"
        options={SEX_OPTIONS}
        selectedIds={[draft.sex]}
        onToggle={(id) => onPatchDraft({ sex: id as SexOption })}
      />
      <OptionChips
        title="Тренировочный стаж"
        options={EXPERIENCE_OPTIONS}
        selectedIds={[draft.experienceLevel]}
        onToggle={(id) => onPatchDraft({ experienceLevel: id as ExperienceLevel })}
      />
      <FormField
        label="Тренировок в неделю"
        value={String(draft.workoutsPerWeek || '')}
        keyboardType="numeric"
        error={errors.workoutsPerWeek}
        onChangeText={(value) =>
          onPatchDraft({ workoutsPerWeek: Number(value.replace(/\D/g, '')) || 0 })
        }
      />
      <FormField
        label="Предпочтительная продолжительность, мин"
        value={String(draft.preferredDurationMinutes || '')}
        keyboardType="numeric"
        error={errors.preferredDurationMinutes}
        onChangeText={(value) =>
          onPatchDraft({ preferredDurationMinutes: Number(value.replace(/\D/g, '')) || 0 })
        }
      />
      <OptionChips
        title="Предпочтительные виды нагрузки"
        helperText={errors.preferredLoadTypes}
        options={LOAD_TYPE_OPTIONS}
        selectedIds={draft.preferredLoadTypes}
        onToggle={(id) => onToggleLoadType(id as LoadTypeId)}
      />
    </>
  );
}

export function formatBasicsHeightText(heightCm: number | null | undefined): string {
  return formatHeightCm(heightCm);
}

export function formatBasicsWeightText(weightKg: number | null | undefined): string {
  return formatWeightKg(weightKg);
}
