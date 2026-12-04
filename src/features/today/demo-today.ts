/** Зафиксированные примеры для визуального каркаса. Это не данные пользователя. */
export const DEMO_DATA_NOTICE =
  'Демонстрационные данные. Это пример интерфейса, а не ваши тренировки.';

export type DemoDayStatus = 'completed' | 'planned' | 'missed' | 'empty';

export const demoDayStatusLabel: Record<DemoDayStatus, string> = {
  completed: 'Готово',
  planned: 'План',
  missed: 'Пропуск',
  empty: 'Нет',
};

/** Пример недели: статусы не зависят от реальных тренировок. */
export const demoWeekStatuses: readonly DemoDayStatus[] = [
  'completed',
  'completed',
  'missed',
  'planned',
  'planned',
  'empty',
  'empty',
];

export const demoPlannedWorkout = {
  programName: 'Снижение веса, верх тела',
  exercises: ['Жим гантелей лёжа', 'Тяга верхнего блока', 'Плавание брассом'],
};

export const demoWeekActivity = {
  completedWorkouts: 2,
  plannedWorkouts: 4,
  durationMinutes: 95,
  strengthVolumeKg: 2400,
  swimMeters: 600,
  bikeKm: 8,
  lastWeightKg: '98,4',
};

export const demoCoach = {
  hasNewRecommendation: true,
  summary:
    'Пример текста: объём жима выглядит высоким. Это не анализ ваших тренировок и не рекомендация ИИ.',
};
