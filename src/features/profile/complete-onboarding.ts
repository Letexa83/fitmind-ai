import type { SQLiteDatabase } from 'expo-sqlite';

import type { OnboardingDraft } from '@/domain/profile/defaults';
import { profileDraftSchema, type UserProfile } from '@/domain/profile/schemas';
import type { BodyMeasurement } from '@/domain/measurements/schemas';
import { insertBodyMeasurement } from '@/database/repositories/measurements-repository';
import {
  getUserProfile,
  ProfileCorruptError,
  upsertUserProfile,
} from '@/database/repositories/profile-repository';
import { getAppSettings } from '@/database/repositories/settings-repository';
import { deleteProfileData } from '@/features/profile/delete-profile';
import { normalizeOptionalComment } from '@/features/profile/normalize-comments';
import { nowIsoUtc, toLocalDateString } from '@/utils/datetime';
import { createId } from '@/utils/id';

export function buildProfileFromDraft(draft: OnboardingDraft, existing?: UserProfile | null): UserProfile {
  const timestamp = nowIsoUtc();
  const draftForValidation = {
    ...draft,
    displayName: draft.displayName?.trim() ? draft.displayName.trim() : null,
    currentWeightKg: draft.currentWeightKg ?? Number.NaN,
    unwantedExercises: normalizeOptionalComment(draft.unwantedExercises),
    loadRestrictions: normalizeOptionalComment(draft.loadRestrictions),
    recoveryNotes: normalizeOptionalComment(draft.recoveryNotes),
    aiComments: normalizeOptionalComment(draft.aiComments),
  };

  const parsedDraft = profileDraftSchema.parse(draftForValidation);

  return {
    ...parsedDraft,
    id: existing?.id ?? createId(),
    onboardingCompletedAt: existing?.onboardingCompletedAt ?? timestamp,
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
}

export async function completeOnboarding(
  db: SQLiteDatabase,
  draft: OnboardingDraft,
): Promise<UserProfile> {
  // Один пользователь — один профиль: повторный вход в мастер обновляет существующую строку.
  let existing: UserProfile | null = null;
  try {
    existing = await getUserProfile(db);
  } catch (error) {
    if (error instanceof ProfileCorruptError) {
      await deleteProfileData(db);
      existing = null;
    } else {
      throw error;
    }
  }

  if (existing) {
    return saveProfileChanges(db, draft, existing);
  }

  const profile = buildProfileFromDraft(draft);
  const timestamp = nowIsoUtc();

  const measurement: BodyMeasurement = {
    id: createId(),
    measuredAt: timestamp,
    localDate: toLocalDateString(),
    weightKg: profile.currentWeightKg,
    waistCm: null,
    chestCm: null,
    bicepsCm: null,
    bodyFatPercent: null,
    comment: 'Начальный вес из мастера настройки',
    createdAt: timestamp,
  };

  await db.withTransactionAsync(async () => {
    await upsertUserProfile(db, profile);
    await insertBodyMeasurement(db, measurement);
    await getAppSettings(db);
  });

  return profile;
}

export async function saveProfileChanges(
  db: SQLiteDatabase,
  draft: OnboardingDraft,
  existing: UserProfile,
): Promise<UserProfile> {
  const profile = buildProfileFromDraft(draft, existing);
  const weightChanged = existing.currentWeightKg !== profile.currentWeightKg;
  const timestamp = nowIsoUtc();

  await db.withTransactionAsync(async () => {
    await upsertUserProfile(db, profile);

    if (weightChanged) {
      await insertBodyMeasurement(db, {
        id: createId(),
        measuredAt: timestamp,
        localDate: toLocalDateString(),
        weightKg: profile.currentWeightKg,
        waistCm: null,
        chestCm: null,
        bicepsCm: null,
        bodyFatPercent: null,
        comment: 'Обновление веса из профиля',
        createdAt: timestamp,
      });
    }
  });

  return profile;
}
