import type { SQLiteDatabase } from 'expo-sqlite';

import { userProfileSchema, type UserProfile } from '@/domain/profile/schemas';
import { commentFromDb, commentToDb } from '@/features/profile/normalize-comments';

export class ProfileCorruptError extends Error {
  constructor(message = 'Профиль в базе повреждён или несовместим с этой версией приложения.') {
    super(message);
    this.name = 'ProfileCorruptError';
  }
}

type ProfileRow = {
  id: string;
  display_name: string | null;
  age: number;
  height_cm: number;
  current_weight_kg: number;
  target_weight_kg: number | null;
  sex: string;
  experience_level: string;
  workouts_per_week: number;
  preferred_duration_minutes: number;
  preferred_load_types: string;
  goals: string;
  priority_muscle_groups: string;
  excluded_muscle_groups: string;
  unwanted_exercises: string;
  load_restrictions: string;
  recovery_notes: string;
  available_equipment: string;
  ai_comments: string;
  onboarding_completed_at: string;
  created_at: string;
  updated_at: string;
};

function parseJsonField<T>(raw: string, fieldName: string): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new ProfileCorruptError(`Не удалось прочитать поле профиля: ${fieldName}.`);
  }
}

function mapRow(row: ProfileRow): UserProfile {
  try {
    return userProfileSchema.parse({
      id: row.id,
      displayName: row.display_name,
      age: row.age,
      heightCm: row.height_cm,
      currentWeightKg: row.current_weight_kg,
      targetWeightKg: row.target_weight_kg,
      sex: row.sex,
      experienceLevel: row.experience_level,
      workoutsPerWeek: row.workouts_per_week,
      preferredDurationMinutes: row.preferred_duration_minutes,
      preferredLoadTypes: parseJsonField(row.preferred_load_types, 'preferred_load_types'),
      goals: parseJsonField(row.goals, 'goals'),
      priorityMuscleGroups: parseJsonField(row.priority_muscle_groups, 'priority_muscle_groups'),
      excludedMuscleGroups: parseJsonField(row.excluded_muscle_groups, 'excluded_muscle_groups'),
      unwantedExercises: commentFromDb(row.unwanted_exercises),
      loadRestrictions: commentFromDb(row.load_restrictions),
      recoveryNotes: commentFromDb(row.recovery_notes),
      availableEquipment: parseJsonField(row.available_equipment, 'available_equipment'),
      aiComments: commentFromDb(row.ai_comments),
      onboardingCompletedAt: row.onboarding_completed_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  } catch (error) {
    if (error instanceof ProfileCorruptError) {
      throw error;
    }
    throw new ProfileCorruptError();
  }
}

export async function getUserProfile(db: SQLiteDatabase): Promise<UserProfile | null> {
  const row = await db.getFirstAsync<ProfileRow>(
    'SELECT * FROM user_profile ORDER BY created_at ASC LIMIT 1',
  );
  return row ? mapRow(row) : null;
}

export async function deleteAllUserProfiles(db: SQLiteDatabase): Promise<void> {
  await db.runAsync('DELETE FROM user_profile');
}

/**
 * Сохраняет профиль и удаляет любые другие строки —
 * в приложении допускается только один пользователь.
 */
export async function upsertUserProfile(db: SQLiteDatabase, profile: UserProfile): Promise<void> {
  const parsed = userProfileSchema.parse(profile);

  await db.runAsync(
    `INSERT INTO user_profile (
      id, display_name, age, height_cm, current_weight_kg, target_weight_kg, sex, experience_level,
      workouts_per_week, preferred_duration_minutes, preferred_load_types, goals,
      priority_muscle_groups, excluded_muscle_groups, unwanted_exercises, load_restrictions,
      recovery_notes, available_equipment, ai_comments, onboarding_completed_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      display_name = excluded.display_name,
      age = excluded.age,
      height_cm = excluded.height_cm,
      current_weight_kg = excluded.current_weight_kg,
      target_weight_kg = excluded.target_weight_kg,
      sex = excluded.sex,
      experience_level = excluded.experience_level,
      workouts_per_week = excluded.workouts_per_week,
      preferred_duration_minutes = excluded.preferred_duration_minutes,
      preferred_load_types = excluded.preferred_load_types,
      goals = excluded.goals,
      priority_muscle_groups = excluded.priority_muscle_groups,
      excluded_muscle_groups = excluded.excluded_muscle_groups,
      unwanted_exercises = excluded.unwanted_exercises,
      load_restrictions = excluded.load_restrictions,
      recovery_notes = excluded.recovery_notes,
      available_equipment = excluded.available_equipment,
      ai_comments = excluded.ai_comments,
      onboarding_completed_at = excluded.onboarding_completed_at,
      updated_at = excluded.updated_at`,
    parsed.id,
    parsed.displayName,
    parsed.age,
    parsed.heightCm,
    parsed.currentWeightKg,
    parsed.targetWeightKg,
    parsed.sex,
    parsed.experienceLevel,
    parsed.workoutsPerWeek,
    parsed.preferredDurationMinutes,
    JSON.stringify(parsed.preferredLoadTypes),
    JSON.stringify(parsed.goals),
    JSON.stringify(parsed.priorityMuscleGroups),
    JSON.stringify(parsed.excludedMuscleGroups),
    commentToDb(parsed.unwantedExercises),
    commentToDb(parsed.loadRestrictions),
    commentToDb(parsed.recoveryNotes),
    JSON.stringify(parsed.availableEquipment),
    commentToDb(parsed.aiComments),
    parsed.onboardingCompletedAt,
    parsed.createdAt,
    parsed.updatedAt,
  );

  await db.runAsync('DELETE FROM user_profile WHERE id != ?', parsed.id);
}
