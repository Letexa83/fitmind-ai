import { create } from 'zustand';

export type CalendarUiFilter = {
  programId: string | null;
  planningCycleId: string | null;
  selectedDate: string | null;
};

type CalendarUiState = {
  filter: CalendarUiFilter;
  setFilter: (patch: Partial<CalendarUiFilter>) => void;
  clearFilter: () => void;
  /** Переход из Плана: применить фильтр и опционально дату. */
  openWithFilter: (input: {
    programId?: string | null;
    planningCycleId?: string | null;
    selectedDate?: string | null;
  }) => void;
};

const emptyFilter: CalendarUiFilter = {
  programId: null,
  planningCycleId: null,
  selectedDate: null,
};

export const useCalendarUiStore = create<CalendarUiState>((set) => ({
  filter: emptyFilter,
  setFilter: (patch) =>
    set((state) => ({
      filter: { ...state.filter, ...patch },
    })),
  clearFilter: () => set({ filter: emptyFilter }),
  openWithFilter: (input) =>
    set({
      filter: {
        programId: input.programId ?? null,
        planningCycleId: input.planningCycleId ?? null,
        selectedDate: input.selectedDate ?? null,
      },
    }),
}));
