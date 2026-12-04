import { createStarterProfileDraft } from '@/domain/profile/defaults';
import { validateBasicsFields } from '@/features/profile/validate-basics';

describe('валидация основных параметров', () => {
  test('отклоняет рост и частоту вне диапазона с русскими сообщениями', () => {
    const draft = {
      ...createStarterProfileDraft(),
      age: 45,
      workoutsPerWeek: 0,
      preferredDurationMinutes: 10,
    };

    const result = validateBasicsFields({
      draft,
      heightText: '100',
      weightText: '98,4',
      targetWeightText: '',
    });

    expect(result.errors.heightCm).toMatch(/120 до 250/);
    expect(result.errors.workoutsPerWeek).toMatch(/1 до 14/);
    expect(result.errors.preferredDurationMinutes).toMatch(/15 до 240/);
  });

  test('принимает корректный дробный рост', () => {
    const draft = createStarterProfileDraft();
    const result = validateBasicsFields({
      draft,
      heightText: '180,5',
      weightText: '90',
      targetWeightText: '',
    });

    expect(result.errors).toEqual({});
    expect(result.values.heightCm).toBe(180.5);
    expect(result.values.currentWeightKg).toBe(90);
  });
});
