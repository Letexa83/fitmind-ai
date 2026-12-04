import type { SQLiteDatabase } from 'expo-sqlite';

import {
  bodyMeasurementSchema,
  type BodyMeasurement,
} from '@/domain/measurements/schemas';

type MeasurementRow = {
  id: string;
  measured_at: string;
  local_date: string;
  weight_kg: number | null;
  waist_cm: number | null;
  chest_cm: number | null;
  biceps_cm: number | null;
  body_fat_percent: number | null;
  comment: string | null;
  created_at: string;
};

function mapRow(row: MeasurementRow): BodyMeasurement {
  return bodyMeasurementSchema.parse({
    id: row.id,
    measuredAt: row.measured_at,
    localDate: row.local_date,
    weightKg: row.weight_kg,
    waistCm: row.waist_cm,
    chestCm: row.chest_cm,
    bicepsCm: row.biceps_cm,
    bodyFatPercent: row.body_fat_percent,
    comment: row.comment,
    createdAt: row.created_at,
  });
}

export async function deleteAllBodyMeasurements(db: SQLiteDatabase): Promise<void> {
  await db.runAsync('DELETE FROM body_measurements');
}

export async function insertBodyMeasurement(
  db: SQLiteDatabase,
  measurement: BodyMeasurement,
): Promise<void> {
  const parsed = bodyMeasurementSchema.parse(measurement);

  await db.runAsync(
    `INSERT INTO body_measurements (
      id, measured_at, local_date, weight_kg, waist_cm, chest_cm, biceps_cm,
      body_fat_percent, comment, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    parsed.id,
    parsed.measuredAt,
    parsed.localDate,
    parsed.weightKg,
    parsed.waistCm,
    parsed.chestCm,
    parsed.bicepsCm,
    parsed.bodyFatPercent,
    parsed.comment,
    parsed.createdAt,
  );
}

export async function getLatestWeightKg(db: SQLiteDatabase): Promise<number | null> {
  const row = await db.getFirstAsync<{ weight_kg: number | null }>(
    `SELECT weight_kg FROM body_measurements
     WHERE weight_kg IS NOT NULL
     ORDER BY measured_at DESC
     LIMIT 1`,
  );
  return row?.weight_kg ?? null;
}

export async function listBodyMeasurements(db: SQLiteDatabase): Promise<BodyMeasurement[]> {
  const rows = await db.getAllAsync<MeasurementRow>(
    `SELECT * FROM body_measurements ORDER BY measured_at DESC`,
  );
  return rows.map(mapRow);
}
