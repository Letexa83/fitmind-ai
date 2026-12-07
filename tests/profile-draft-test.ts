import {
  createStarterProfileDraft,
  profileToDraft,
} from '@/domain/profile/defaults';
import { buildProfileFromDraft } from '@/features/profile/complete-onboarding';
import { createId } from '@/utils/id';
import { roundWeightKg } from '@/utils/number-input';

describe('профиль из черновика', () => {
  test('стартовый черновик требует вес перед сохранением', () => {
    const draft = createStarterProfileDraft();
    expect(draft.currentWeightKg).toBeNull();
    expect(() => buildProfileFromDraft(draft)).toThrow();
  });

  test('сборка профиля сохраняет id при обновлении', () => {
    const draft = {
      ...createStarterProfileDraft(),
      currentWeightKg: 98.4,
      targetWeightKg: 90,
    };
    const created = buildProfileFromDraft(draft);
    const existing = {
      ...created,
      id: createId(),
      onboardingCompletedAt: '2026-01-01T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const updated = buildProfileFromDraft(
      { ...draft, currentWeightKg: 97.5 },
      existing,
    );

    expect(updated.id).toBe(existing.id);
    expect(updated.currentWeightKg).toBe(97.5);
    expect(updated.createdAt).toBe(existing.createdAt);
    expect(updated.onboardingCompletedAt).toBe(existing.onboardingCompletedAt);
  });

  test('profileToDraft копирует поля без метаданных', () => {
    const draft = {
      ...createStarterProfileDraft(),
      displayName: 'Алексей',
      currentWeightKg: 100,
      targetWeightKg: null,
    };
    const profile = buildProfileFromDraft(draft);
    const back = profileToDraft(profile);

    expect(back.age).toBe(profile.age);
    expect(back.displayName).toBe('Алексей');
    expect(back.currentWeightKg).toBe(profile.currentWeightKg);
    expect(back.goals).toEqual(profile.goals);
    expect(back).not.toHaveProperty('id');
  });

  test('пустое имя сохраняется как null', () => {
    const profile = buildProfileFromDraft({
      ...createStarterProfileDraft(),
      displayName: '   ',
      currentWeightKg: 90,
    });
    expect(profile.displayName).toBeNull();
  });

  test('вес округляется до одного знака', () => {
    expect(roundWeightKg(98.44)).toBe(98.4);
    expect(roundWeightKg(98.45)).toBe(98.5);
  });
});
