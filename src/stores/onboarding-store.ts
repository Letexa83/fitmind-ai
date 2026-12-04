import { create } from 'zustand';

import { createStarterProfileDraft, type OnboardingDraft } from '@/domain/profile/defaults';
import type { GoalSelection } from '@/domain/profile/schemas';
import type {
  EquipmentId,
  GoalId,
  LoadTypeId,
  MuscleGroupId,
} from '@/domain/profile/constants';

type OnboardingState = {
  draft: OnboardingDraft;
  resetDraft: () => void;
  loadFromProfile: (draft: OnboardingDraft) => void;
  patchDraft: (patch: Partial<OnboardingDraft>) => void;
  toggleLoadType: (id: LoadTypeId) => void;
  toggleGoal: (id: GoalId) => void;
  togglePriorityMuscle: (id: MuscleGroupId) => void;
  toggleExcludedMuscle: (id: MuscleGroupId) => void;
  toggleEquipment: (id: EquipmentId) => void;
};

function toggleInList<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function reorderGoals(goals: GoalSelection[]): GoalSelection[] {
  return goals.map((goal, index) => ({ ...goal, priority: index + 1 }));
}

export const useOnboardingStore = create<OnboardingState>((set, get) => ({
  draft: createStarterProfileDraft(),
  resetDraft: () => set({ draft: createStarterProfileDraft() }),
  loadFromProfile: (draft) => set({ draft }),
  patchDraft: (patch) => set({ draft: { ...get().draft, ...patch } }),
  toggleLoadType: (id) =>
    set({
      draft: {
        ...get().draft,
        preferredLoadTypes: toggleInList(get().draft.preferredLoadTypes, id),
      },
    }),
  toggleGoal: (id) => {
    const current = get().draft.goals;
    const exists = current.find((goal) => goal.id === id);
    const next = exists
      ? reorderGoals(current.filter((goal) => goal.id !== id))
      : reorderGoals([...current, { id, priority: current.length + 1 }]);
    set({ draft: { ...get().draft, goals: next } });
  },
  togglePriorityMuscle: (id) =>
    set({
      draft: {
        ...get().draft,
        priorityMuscleGroups: toggleInList(get().draft.priorityMuscleGroups, id),
        excludedMuscleGroups: get().draft.excludedMuscleGroups.filter((item) => item !== id),
      },
    }),
  toggleExcludedMuscle: (id) =>
    set({
      draft: {
        ...get().draft,
        excludedMuscleGroups: toggleInList(get().draft.excludedMuscleGroups, id),
        priorityMuscleGroups: get().draft.priorityMuscleGroups.filter((item) => item !== id),
      },
    }),
  toggleEquipment: (id) =>
    set({
      draft: {
        ...get().draft,
        availableEquipment: toggleInList(get().draft.availableEquipment, id),
      },
    }),
}));
