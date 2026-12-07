import type {
  DumbbellWeightMode,
  ExerciseCategory,
  LoadKind,
  MuscleRole,
} from '@/domain/exercises/constants';
import type { MuscleGroupId } from '@/domain/profile/constants';

export type StarterExerciseDefinition = {
  catalogKey: string;
  name: string;
  category: ExerciseCategory;
  loadKind: LoadKind;
  dumbbellWeightMode: DumbbellWeightMode | null;
  recommendedRestSeconds: number | null;
  muscles: readonly { muscleGroup: MuscleGroupId; role: MuscleRole }[];
};

/** Стартовый справочник. В базу пишется один раз, см. stage3-seed. */
export const STARTER_EXERCISES: readonly StarterExerciseDefinition[] = [
  {
    catalogKey: 'dumbbell_bench_press',
    name: 'Жим гантелей лёжа',
    category: 'dumbbells',
    loadKind: 'strength',
    dumbbellWeightMode: 'per_dumbbell',
    recommendedRestSeconds: 90,
    muscles: [
      { muscleGroup: 'chest', role: 'primary' },
      { muscleGroup: 'shoulders', role: 'secondary' },
      { muscleGroup: 'triceps', role: 'secondary' },
    ],
  },
  {
    catalogKey: 'dumbbell_shoulder_press',
    name: 'Жим гантелей вверх от плеч',
    category: 'dumbbells',
    loadKind: 'strength',
    dumbbellWeightMode: 'per_dumbbell',
    recommendedRestSeconds: 90,
    muscles: [
      { muscleGroup: 'shoulders', role: 'primary' },
      { muscleGroup: 'triceps', role: 'secondary' },
    ],
  },
  {
    catalogKey: 'dumbbell_lateral_raise',
    name: 'Разведение гантелей в стороны',
    category: 'dumbbells',
    loadKind: 'strength',
    dumbbellWeightMode: 'per_dumbbell',
    recommendedRestSeconds: 90,
    muscles: [
      { muscleGroup: 'shoulders', role: 'primary' },
    ],
  },
  {
    catalogKey: 'dumbbell_biceps_curl',
    name: 'Сгибание рук на бицепс',
    category: 'dumbbells',
    loadKind: 'strength',
    dumbbellWeightMode: 'per_dumbbell',
    recommendedRestSeconds: 90,
    muscles: [
      { muscleGroup: 'biceps', role: 'primary' },
      { muscleGroup: 'forearms', role: 'secondary' },
    ],
  },
  {
    catalogKey: 'triceps_extension',
    name: 'Разгибание рук на трицепс',
    category: 'cables',
    loadKind: 'strength',
    dumbbellWeightMode: null,
    recommendedRestSeconds: 90,
    muscles: [{ muscleGroup: 'triceps', role: 'primary' }],
  },
  {
    catalogKey: 'lat_pulldown',
    name: 'Тяга верхнего блока',
    category: 'cables',
    loadKind: 'strength',
    dumbbellWeightMode: null,
    recommendedRestSeconds: 90,
    muscles: [
      { muscleGroup: 'back', role: 'primary' },
      { muscleGroup: 'biceps', role: 'secondary' },
    ],
  },
  {
    catalogKey: 'horizontal_row',
    name: 'Горизонтальная тяга',
    category: 'cables',
    loadKind: 'strength',
    dumbbellWeightMode: null,
    recommendedRestSeconds: 90,
    muscles: [
      { muscleGroup: 'back', role: 'primary' },
      { muscleGroup: 'biceps', role: 'secondary' },
    ],
  },
  {
    catalogKey: 'pec_deck',
    name: 'Сведение рук в тренажёре',
    category: 'machines',
    loadKind: 'strength',
    dumbbellWeightMode: null,
    recommendedRestSeconds: 90,
    muscles: [{ muscleGroup: 'chest', role: 'primary' }],
  },
  {
    catalogKey: 'dumbbell_row',
    name: 'Тяга гантели к поясу',
    category: 'dumbbells',
    loadKind: 'strength',
    dumbbellWeightMode: 'per_dumbbell',
    recommendedRestSeconds: 90,
    muscles: [
      { muscleGroup: 'back', role: 'primary' },
      { muscleGroup: 'biceps', role: 'secondary' },
    ],
  },
  {
    catalogKey: 'breaststroke',
    name: 'Плавание брассом',
    category: 'swimming',
    loadKind: 'swimming',
    dumbbellWeightMode: null,
    recommendedRestSeconds: null,
    muscles: [{ muscleGroup: 'endurance', role: 'primary' }],
  },
  {
    catalogKey: 'stationary_bike',
    name: 'Велотренажёр',
    category: 'bike',
    loadKind: 'bike',
    dumbbellWeightMode: null,
    recommendedRestSeconds: null,
    muscles: [{ muscleGroup: 'endurance', role: 'primary' }],
  },
  {
    catalogKey: 'treadmill',
    name: 'Беговая дорожка',
    category: 'treadmill',
    loadKind: 'treadmill',
    dumbbellWeightMode: null,
    recommendedRestSeconds: null,
    muscles: [{ muscleGroup: 'endurance', role: 'primary' }],
  },
];
