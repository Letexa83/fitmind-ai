export const GOAL_OPTIONS = [
  { id: 'weight_loss', label: 'Снижение веса' },
  { id: 'muscle_gain', label: 'Набор мышечной массы' },
  { id: 'strength', label: 'Увеличение силы' },
  { id: 'endurance', label: 'Повышение выносливости' },
  { id: 'maintain', label: 'Поддержание физической формы' },
  { id: 'mobility', label: 'Улучшение подвижности' },
  { id: 'swim_technique', label: 'Улучшение техники плавания' },
] as const;

export type GoalId = (typeof GOAL_OPTIONS)[number]['id'];

export const MUSCLE_GROUP_OPTIONS = [
  { id: 'chest', label: 'Грудь' },
  { id: 'back', label: 'Спина' },
  { id: 'shoulders', label: 'Плечи' },
  { id: 'biceps', label: 'Бицепс' },
  { id: 'triceps', label: 'Трицепс' },
  { id: 'forearms', label: 'Предплечья' },
  { id: 'abs', label: 'Пресс' },
  { id: 'glutes', label: 'Ягодицы' },
  { id: 'quads', label: 'Квадрицепс' },
  { id: 'hamstrings', label: 'Задняя поверхность бедра' },
  { id: 'calves', label: 'Икры' },
  { id: 'endurance', label: 'Общая выносливость' },
] as const;

export type MuscleGroupId = (typeof MUSCLE_GROUP_OPTIONS)[number]['id'];

export const LOAD_TYPE_OPTIONS = [
  { id: 'machines', label: 'Тренажёры' },
  { id: 'dumbbells', label: 'Гантели' },
  { id: 'bodyweight', label: 'Собственный вес' },
  { id: 'swimming', label: 'Плавание' },
  { id: 'bike', label: 'Велотренажёр' },
] as const;

export type LoadTypeId = (typeof LOAD_TYPE_OPTIONS)[number]['id'];

export const EXPERIENCE_OPTIONS = [
  { id: 'beginner', label: 'Новичок' },
  { id: 'intermediate', label: 'Средний' },
  { id: 'advanced', label: 'Опытный' },
] as const;

export type ExperienceLevel = (typeof EXPERIENCE_OPTIONS)[number]['id'];

export const SEX_OPTIONS = [
  { id: 'unspecified', label: 'Не указывать' },
  { id: 'male', label: 'Мужской' },
  { id: 'female', label: 'Женский' },
] as const;

export type SexOption = (typeof SEX_OPTIONS)[number]['id'];

export const EQUIPMENT_OPTIONS = [
  { id: 'gym_machines', label: 'Тренажёры зала' },
  { id: 'dumbbells', label: 'Гантели' },
  { id: 'barbell', label: 'Штанга' },
  { id: 'cables', label: 'Блоки и кроссоверы' },
  { id: 'pool', label: 'Бассейн' },
  { id: 'bike', label: 'Велотренажёр' },
  { id: 'bodyweight', label: 'Только собственный вес' },
] as const;

export type EquipmentId = (typeof EQUIPMENT_OPTIONS)[number]['id'];
