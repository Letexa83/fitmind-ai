import type { OnboardingDraft } from '@/domain/profile/defaults';
import {
  parseHeightCmInput,
  parseWeightKgInput,
} from '@/utils/number-input';

export type BasicsFieldErrors = Partial<
  Record<
    | 'displayName'
    | 'age'
    | 'heightCm'
    | 'currentWeightKg'
    | 'targetWeightKg'
    | 'workoutsPerWeek'
    | 'preferredDurationMinutes'
    | 'preferredLoadTypes',
    string
  >
>;

export type BasicsValidationResult = {
  errors: BasicsFieldErrors;
  values: {
    age: number;
    heightCm: number | null;
    currentWeightKg: number | null;
    targetWeightKg: number | null;
    workoutsPerWeek: number;
    preferredDurationMinutes: number;
  };
};

export function validateBasicsFields(input: {
  draft: OnboardingDraft;
  heightText: string;
  weightText: string;
  targetWeightText: string;
}): BasicsValidationResult {
  const { draft, heightText, weightText, targetWeightText } = input;
  const heightCm = parseHeightCmInput(heightText);
  const currentWeightKg = parseWeightKgInput(weightText);
  const targetWeightKg = targetWeightText.trim().length
    ? parseWeightKgInput(targetWeightText)
    : null;

  const errors: BasicsFieldErrors = {};
  const displayName = draft.displayName?.trim() ?? '';
  if (displayName.length > 40) {
    errors.displayName = 'Имя не длиннее 40 символов.';
  }

  if (draft.age < 14 || draft.age > 100) {
    errors.age = 'Укажите возраст от 14 до 100 лет.';
  }
  if (heightCm === null || heightCm < 120 || heightCm > 250) {
    errors.heightCm = 'Укажите рост от 120 до 250 см.';
  }
  if (currentWeightKg === null || currentWeightKg < 30 || currentWeightKg > 300) {
    errors.currentWeightKg = 'Укажите вес от 30 до 300 кг с одним знаком после запятой.';
  }
  if (targetWeightKg !== null && (targetWeightKg < 30 || targetWeightKg > 300)) {
    errors.targetWeightKg = 'Целевой вес должен быть от 30 до 300 кг.';
  }
  if (draft.workoutsPerWeek < 1 || draft.workoutsPerWeek > 14) {
    errors.workoutsPerWeek = 'Укажите от 1 до 14 тренировок в неделю.';
  }
  if (draft.preferredDurationMinutes < 15 || draft.preferredDurationMinutes > 240) {
    errors.preferredDurationMinutes = 'Укажите продолжительность от 15 до 240 минут.';
  }
  if (draft.preferredLoadTypes.length === 0) {
    errors.preferredLoadTypes = 'Выберите хотя бы один вид нагрузки.';
  }

  return {
    errors,
    values: {
      age: draft.age,
      heightCm,
      currentWeightKg,
      targetWeightKg,
      workoutsPerWeek: draft.workoutsPerWeek,
      preferredDurationMinutes: draft.preferredDurationMinutes,
    },
  };
}

export function firstBasicsErrorMessage(errors: BasicsFieldErrors): string | null {
  const order: (keyof BasicsFieldErrors)[] = [
    'displayName',
    'age',
    'heightCm',
    'currentWeightKg',
    'targetWeightKg',
    'workoutsPerWeek',
    'preferredDurationMinutes',
    'preferredLoadTypes',
  ];
  for (const key of order) {
    const message = errors[key];
    if (message) {
      return message;
    }
  }
  return null;
}
