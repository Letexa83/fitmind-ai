import { create } from 'zustand';

import type { ExercisePickerScenario } from '@/stores/exercise-picker-store';

/**
 * Лёгкий мост между экранами создания справочника и вызывающим контекстом.
 * Не хранит черновики программ/сессий — только id только что созданных сущностей.
 */
type CatalogCreateBridgeStore = {
  lastCreatedExerciseId: string | null;
  lastCreatedEquipmentId: string | null;
  autoSelectScenario: ExercisePickerScenario | null;
  markExerciseCreated: (
    id: string,
    options?: { autoSelectScenario?: ExercisePickerScenario | null },
  ) => void;
  markEquipmentCreated: (id: string) => void;
  /** Забирает результат создания упражнения целиком (id + сценарий автоотметки). */
  takeCreatedExercise: () => {
    id: string;
    autoSelectScenario: ExercisePickerScenario | null;
  } | null;
  takeLastCreatedEquipmentId: () => string | null;
};

export const useCatalogCreateBridgeStore = create<CatalogCreateBridgeStore>((set, get) => ({
  lastCreatedExerciseId: null,
  lastCreatedEquipmentId: null,
  autoSelectScenario: null,
  markExerciseCreated: (id, options) => {
    set({
      lastCreatedExerciseId: id,
      autoSelectScenario: options?.autoSelectScenario ?? null,
    });
  },
  markEquipmentCreated: (id) => {
    set({ lastCreatedEquipmentId: id });
  },
  takeCreatedExercise: () => {
    const id = get().lastCreatedExerciseId;
    if (!id) {
      return null;
    }
    const autoSelectScenario = get().autoSelectScenario;
    set({ lastCreatedExerciseId: null, autoSelectScenario: null });
    return { id, autoSelectScenario };
  },
  takeLastCreatedEquipmentId: () => {
    const id = get().lastCreatedEquipmentId;
    if (id) {
      set({ lastCreatedEquipmentId: null });
    }
    return id;
  },
}));
