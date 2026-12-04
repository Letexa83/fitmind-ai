import { FormField } from '@/components/form-field';
import { OptionChips } from '@/components/option-chips';
import {
  EQUIPMENT_OPTIONS,
  MUSCLE_GROUP_OPTIONS,
  type EquipmentId,
  type MuscleGroupId,
} from '@/domain/profile/constants';
import type { OnboardingDraft } from '@/domain/profile/defaults';

type ProfileLimitsFieldsProps = {
  draft: OnboardingDraft;
  onPatchDraft: (patch: Partial<OnboardingDraft>) => void;
  onTogglePriorityMuscle: (id: MuscleGroupId) => void;
  onToggleExcludedMuscle: (id: MuscleGroupId) => void;
  onToggleEquipment: (id: EquipmentId) => void;
};

export function ProfileLimitsFields({
  draft,
  onPatchDraft,
  onTogglePriorityMuscle,
  onToggleExcludedMuscle,
  onToggleEquipment,
}: ProfileLimitsFieldsProps) {
  return (
    <>
      <OptionChips
        title="Приоритетные мышечные группы"
        options={MUSCLE_GROUP_OPTIONS}
        selectedIds={draft.priorityMuscleGroups}
        onToggle={(id) => onTogglePriorityMuscle(id as MuscleGroupId)}
      />
      <OptionChips
        title="Исключаемые мышечные группы"
        options={MUSCLE_GROUP_OPTIONS}
        selectedIds={draft.excludedMuscleGroups}
        onToggle={(id) => onToggleExcludedMuscle(id as MuscleGroupId)}
      />
      <OptionChips
        title="Доступное оборудование"
        options={EQUIPMENT_OPTIONS}
        selectedIds={draft.availableEquipment}
        onToggle={(id) => onToggleEquipment(id as EquipmentId)}
      />
      <FormField
        label="Нежелательные упражнения"
        value={draft.unwantedExercises ?? ''}
        onChangeText={(value) => onPatchDraft({ unwantedExercises: value })}
        multiline
      />
      <FormField
        label="Ограничения по нагрузке"
        value={draft.loadRestrictions ?? ''}
        onChangeText={(value) => onPatchDraft({ loadRestrictions: value })}
        multiline
      />
      <FormField
        label="Особенности восстановления"
        value={draft.recoveryNotes ?? ''}
        onChangeText={(value) => onPatchDraft({ recoveryNotes: value })}
        multiline
      />
      <FormField
        label="Комментарии для ИИ"
        value={draft.aiComments ?? ''}
        onChangeText={(value) => onPatchDraft({ aiComments: value })}
        multiline
      />
    </>
  );
}
