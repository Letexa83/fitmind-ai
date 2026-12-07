import { create } from 'zustand';

import {
  createEmptyFilterState,
  DEFAULT_EXERCISE_FILTER_STATE,
  type ExerciseFilterState,
} from '@/features/exercises/exercise-filter';

export type ExercisePickerScenario =
  | 'directory'
  | 'program_add'
  | 'session_add'
  | 'session_replace';

type ScenarioBucket = {
  filters: ExerciseFilterState;
  selectedIds: string[];
};

type ExercisePickerStore = {
  byScenario: Partial<Record<ExercisePickerScenario, ScenarioBucket>>;
  ensure: (scenario: ExercisePickerScenario) => void;
  setFilters: (
    scenario: ExercisePickerScenario,
    patch: Partial<ExerciseFilterState> | ((prev: ExerciseFilterState) => ExerciseFilterState),
  ) => void;
  resetFilters: (scenario: ExercisePickerScenario) => void;
  setSelectedIds: (scenario: ExercisePickerScenario, ids: string[]) => void;
  toggleSelectedId: (scenario: ExercisePickerScenario, id: string) => void;
  clearSelected: (scenario: ExercisePickerScenario) => void;
};

function emptyBucket(): ScenarioBucket {
  return { filters: createEmptyFilterState(), selectedIds: [] };
}

export const useExercisePickerStore = create<ExercisePickerStore>((set, get) => ({
  byScenario: {},
  ensure: (scenario) => {
    if (get().byScenario[scenario]) {
      return;
    }
    set((state) => ({
      byScenario: { ...state.byScenario, [scenario]: emptyBucket() },
    }));
  },
  setFilters: (scenario, patch) => {
    set((state) => {
      const current = state.byScenario[scenario] ?? emptyBucket();
      const nextFilters =
        typeof patch === 'function' ? patch(current.filters) : { ...current.filters, ...patch };
      return {
        byScenario: {
          ...state.byScenario,
          [scenario]: { ...current, filters: nextFilters },
        },
      };
    });
  },
  resetFilters: (scenario) => {
    set((state) => {
      const current = state.byScenario[scenario] ?? emptyBucket();
      return {
        byScenario: {
          ...state.byScenario,
          [scenario]: { ...current, filters: createEmptyFilterState() },
        },
      };
    });
  },
  setSelectedIds: (scenario, ids) => {
    set((state) => {
      const current = state.byScenario[scenario] ?? emptyBucket();
      return {
        byScenario: {
          ...state.byScenario,
          [scenario]: { ...current, selectedIds: [...ids] },
        },
      };
    });
  },
  toggleSelectedId: (scenario, id) => {
    set((state) => {
      const current = state.byScenario[scenario] ?? emptyBucket();
      const exists = current.selectedIds.includes(id);
      const selectedIds = exists
        ? current.selectedIds.filter((item) => item !== id)
        : [...current.selectedIds, id];
      return {
        byScenario: {
          ...state.byScenario,
          [scenario]: { ...current, selectedIds },
        },
      };
    });
  },
  clearSelected: (scenario) => {
    set((state) => {
      const current = state.byScenario[scenario] ?? emptyBucket();
      return {
        byScenario: {
          ...state.byScenario,
          [scenario]: { ...current, selectedIds: [] },
        },
      };
    });
  },
}));

export function useExercisePickerFilters(scenario: ExercisePickerScenario): ExerciseFilterState {
  return (
    useExercisePickerStore((state) => state.byScenario[scenario]?.filters) ??
    DEFAULT_EXERCISE_FILTER_STATE
  );
}

export function useExercisePickerSelectedIds(scenario: ExercisePickerScenario): string[] {
  return useExercisePickerStore((state) => state.byScenario[scenario]?.selectedIds) ?? [];
}
