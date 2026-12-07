import type { SQLiteDatabase } from 'expo-sqlite';

export type DatabaseStats = {
  programs: number;
  programVersions: number;
  planningCycles: number;
  scheduledWorkouts: number;
  workoutSessions: number;
  strengthSets: number;
  cardioSessions: number;
  exercises: number;
  equipment: number;
  exercisePhotos: number;
  equipmentPhotos: number;
  openSessions: number;
  bodyMeasurements: number;
};

async function count(db: SQLiteDatabase, sql: string): Promise<number> {
  const row = await db.getFirstAsync<{ c: number }>(sql);
  return row?.c ?? 0;
}

export async function collectDatabaseStats(db: SQLiteDatabase): Promise<DatabaseStats> {
  return {
    programs: await count(db, 'SELECT COUNT(*) AS c FROM programs'),
    programVersions: await count(db, 'SELECT COUNT(*) AS c FROM program_versions'),
    planningCycles: await count(db, 'SELECT COUNT(*) AS c FROM planning_cycles'),
    scheduledWorkouts: await count(db, 'SELECT COUNT(*) AS c FROM scheduled_workouts'),
    workoutSessions: await count(db, 'SELECT COUNT(*) AS c FROM workout_sessions'),
    strengthSets: await count(db, 'SELECT COUNT(*) AS c FROM strength_sets'),
    cardioSessions: await count(db, 'SELECT COUNT(*) AS c FROM cardio_sessions'),
    exercises: await count(db, 'SELECT COUNT(*) AS c FROM exercises'),
    equipment: await count(db, 'SELECT COUNT(*) AS c FROM equipment'),
    exercisePhotos: await count(db, 'SELECT COUNT(*) AS c FROM exercise_photos'),
    equipmentPhotos: await count(db, 'SELECT COUNT(*) AS c FROM equipment_photos'),
    openSessions: await count(
      db,
      `SELECT COUNT(*) AS c FROM workout_sessions
       WHERE status IN ('IN_PROGRESS', 'PAUSED')`,
    ),
    bodyMeasurements: await count(db, 'SELECT COUNT(*) AS c FROM body_measurements'),
  };
}
