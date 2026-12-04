export type DemoDayStatus = 'completed' | 'planned' | 'missed' | 'empty';

export const demoDayStatusLabel: Record<DemoDayStatus, string> = {
  completed: 'Готово',
  planned: 'План',
  missed: 'Пропуск',
  empty: 'Нет',
};

/**
 * Демо-статусы привязаны к дню недели (0 = воскресенье … 6 = суббота),
 * а не к позиции в ряду — иначе при «неделя с воскресенья» точки съезжают.
 */
export const demoWeekStatusByWeekday: Readonly<Record<number, DemoDayStatus>> = {
  0: 'empty',
  1: 'completed',
  2: 'completed',
  3: 'missed',
  4: 'planned',
  5: 'planned',
  6: 'empty',
};

export function getDemoStatusForWeekday(weekday: number): DemoDayStatus {
  return demoWeekStatusByWeekday[weekday] ?? 'empty';
}

export const demoPlannedWorkout = {
  programName: 'Снижение веса, верх тела',
  exercises: ['Жим гантелей лёжа', 'Тяга верхнего блока', 'Плавание брассом'],
};

/** Только вымышленные метрики тренировок — без реального веса пользователя. */
export const demoWeekActivity = {
  completedWorkouts: 2,
  plannedWorkouts: 4,
  durationMinutes: 95,
  strengthVolumeKg: 2400,
  swimMeters: 600,
  bikeKm: 8,
};

export const demoCoach = {
  hasNewRecommendation: true,
  summary:
    'Пример текста: объём жима выглядит высоким. Это не анализ ваших тренировок и не рекомендация ИИ.',
};
