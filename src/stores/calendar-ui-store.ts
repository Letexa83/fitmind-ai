import { create } from 'zustand';

import type { CalendarEntryKindFilter } from '@/features/calendar/load-calendar-entries';

export type CalendarUiFilter = {
  programId: string | null;
  planningCycleId: string | null;
  selectedDate: string | null;
  /** all = план + свободные; scheduled / free — сужение списка. */
  entryKind: CalendarEntryKindFilter;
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
    entryKind?: CalendarEntryKindFilter;
  }) => void;
};

const emptyFilter: CalendarUiFilter = {
  programId: null,
  planningCycleId: null,
  selectedDate: null,
  entryKind: 'all',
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
        entryKind: input.entryKind ?? 'all',
      },
    }),
}));
