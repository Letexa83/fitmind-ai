import { MIGRATION_002_SQL } from '@/database/migrations/002_exercises_programs_schedule';
import { exerciseSchema } from '@/domain/exercises/schemas';
import { STARTER_EXERCISES } from '@/domain/exercises/starter-catalog';
import {
  bikePlanParamsSchema,
  planLoadParamsSchema,
  strengthPlanParamsSchema,
  swimmingPlanParamsSchema,
} from '@/domain/programs/load-params';
import { REASON_CATEGORIES, SYSTEM_SCHEDULE_REASONS } from '@/domain/schedule/constants';
import {
  fixedScheduleOccurrenceKey,
  manualScheduleOccurrenceKey,
} from '@/domain/schedule/occurrence-key';
import { scheduledWorkoutSchema } from '@/domain/schedule/schemas';

const STARTER_NAMES = [
  'Жим гантелей лёжа',
  'Жим гантелей вверх от плеч',
  'Разведение гантелей в стороны',
  'Сгибание рук на бицепс',
  'Разгибание рук на трицепс',
  'Тяга верхнего блока',
  'Горизонтальная тяга',
  'Сведение рук в тренажёре',
  'Тяга гантели к поясу',
  'Плавание брассом',
  'Велотренажёр',
  'Беговая дорожка',
];

const REASON_CODES = [
  'WORK',
  'FAMILY',
  'NO_TIME',
  'PHYSICAL_FATIGUE',
  'SLEEP_DEFICIT',
  'POOR_HEALTH',
  'PAIN',
  'LOW_MOTIVATION',
  'EMOTIONAL_FATIGUE',
  'TRAVEL',
  'GYM_UNAVAILABLE',
  'WEATHER',
  'PLANNED_RECOVERY',
  'SCHEDULE_CONFLICT',
  'OTHER',
  'NOT_DISCLOSED',
];

const STAGE3_TABLES = [
  'exercises',
  'exercise_muscles',
  'equipment',
  'exercise_equipment',
  'programs',
  'program_versions',
  'workout_templates',
  'workout_template_items',
  'scheduled_workouts',
  'workout_schedule_events',
  'schedule_change_reasons',
  'workout_schedule_event_reasons',
  'app_data_flags',
];

function testId(index: number): string {
  return `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

describe('данные этапа 3', () => {
  test('миграция 2 создаёт таблицы, индексы и уникальный ключ слота', () => {
    for (const table of STAGE3_TABLES) {
      expect(MIGRATION_002_SQL).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
    expect(MIGRATION_002_SQL).toContain('idx_programs_one_active');
    expect(MIGRATION_002_SQL).toContain('WHERE is_active = 1');
    expect(MIGRATION_002_SQL).toContain('idx_scheduled_workouts_occurrence_key');
    expect(MIGRATION_002_SQL).toContain('schedule_occurrence_key');
    expect(MIGRATION_002_SQL).toContain('idx_exercise_muscles_one_primary');
    expect(MIGRATION_002_SQL).toContain('idx_event_reasons_one_primary');
    expect(MIGRATION_002_SQL).toContain('idx_program_versions_one_draft');
  });

  test('стартовый справочник — 12 согласованных упражнений', () => {
    expect(STARTER_EXERCISES.map((item) => item.name)).toEqual(STARTER_NAMES);

    STARTER_EXERCISES.forEach((definition, index) => {
      const parsed = exerciseSchema.parse({
        id: testId(index + 1),
        catalogKey: definition.catalogKey,
        name: definition.name,
        category: definition.category,
        loadKind: definition.loadKind,
        techniqueDescription: null,
        techniqueNotes: null,
        recommendedRestSeconds: definition.recommendedRestSeconds,
        dumbbellWeightMode: definition.dumbbellWeightMode,
        iconKey: null,
        isFavorite: false,
        isArchived: false,
        isSystem: true,
        muscles: definition.muscles.map((muscle) => ({
          muscleGroup: muscle.muscleGroup,
          role: muscle.role,
        })),
        createdAt: '2026-12-04T12:00:00.000Z',
        updatedAt: '2026-12-04T12:00:00.000Z',
      });
      expect(parsed.muscles.filter((muscle) => muscle.role === 'primary')).toHaveLength(1);
    });
  });

  test('у упражнения одна основная мышечная группа', () => {
    const result = exerciseSchema.safeParse({
      id: testId(30),
      catalogKey: null,
      name: 'Жим',
      category: 'dumbbells',
      loadKind: 'strength',
      techniqueDescription: null,
      techniqueNotes: null,
      recommendedRestSeconds: 90,
      dumbbellWeightMode: 'per_dumbbell',
      iconKey: 'eq_dumbbell',
      isFavorite: false,
      isArchived: false,
      isSystem: false,
      muscles: [
        { muscleGroup: 'chest', role: 'primary' },
        { muscleGroup: 'shoulders', role: 'primary' },
      ],
      createdAt: '2026-12-04T12:00:00.000Z',
      updatedAt: '2026-12-04T12:00:00.000Z',
    });
    expect(result.success).toBe(false);
  });

  test('плановая нагрузка различает силу, плавание и велосипед', () => {
    expect(
      strengthPlanParamsSchema.parse({
        kind: 'strength',
        sets: 3,
        minReps: 8,
        maxReps: 12,
        weightKg: 12.5,
        restSeconds: 90,
        targetRir: 2,
        dumbbellWeightMode: 'per_dumbbell',
        notes: null,
      }).kind,
    ).toBe('strength');

    expect(
      swimmingPlanParamsSchema.parse({
        kind: 'swimming',
        distanceMeters: 500,
        durationSeconds: null,
        poolLengthMeters: 25,
        stroke: 'breaststroke',
        targetIntensity: 6,
        notes: null,
      }).kind,
    ).toBe('swimming');

    expect(
      bikePlanParamsSchema.parse({
        kind: 'bike',
        distanceMeters: 8000,
        durationSeconds: 1200,
        resistanceLevel: 5,
        targetIntensity: null,
        notes: 'Ровный темп',
      }).kind,
    ).toBe('bike');

    expect(
      planLoadParamsSchema.safeParse({
        kind: 'swimming',
        sets: 3,
        minReps: 8,
        maxReps: 10,
      }).success,
    ).toBe(false);

    expect(
      strengthPlanParamsSchema.safeParse({
        kind: 'strength',
        sets: 3,
        minReps: 12,
        maxReps: 8,
        weightKg: null,
        restSeconds: null,
        targetRir: null,
        dumbbellWeightMode: null,
        notes: null,
      }).success,
    ).toBe(false);
  });

  test('системные причины совпадают с согласованным справочником', () => {
    expect(SYSTEM_SCHEDULE_REASONS.map((reason) => reason.code)).toEqual(REASON_CODES);
    for (const reason of SYSTEM_SCHEDULE_REASONS) {
      expect(REASON_CATEGORIES).toContain(reason.category);
      expect(reason.name.trim().length).toBeGreaterThan(0);
    }
  });

  test('ключ слота фиксированного графика не меняется при переносе даты', () => {
    const programId = testId(41);
    const cycleId = testId(46);
    const logicalTemplateId = testId(42);
    const workoutId = testId(43);
    const occurrenceKey = fixedScheduleOccurrenceKey(
      programId,
      cycleId,
      logicalTemplateId,
      '2026-12-08',
    );

    const workout = scheduledWorkoutSchema.parse({
      id: workoutId,
      programId,
      planningCycleId: cycleId,
      programVersionId: testId(44),
      templateId: testId(45),
      logicalTemplateId,
      localDate: '2026-12-10',
      originalLocalDate: '2026-12-08',
      status: 'PLANNED',
      isRescheduled: true,
      origin: 'generated',
      sequenceIndex: null,
      scheduleOccurrenceKey: occurrenceKey,
      timezone: 'local',
      createdAt: '2026-12-04T12:00:00.000Z',
      updatedAt: '2026-12-04T12:00:00.000Z',
    });

    expect(workout.scheduleOccurrenceKey).toBe(
      `fixed:${programId}:${cycleId}:${logicalTemplateId}:2026-12-08`,
    );
    expect(manualScheduleOccurrenceKey(workoutId)).toBe(`manual:${workoutId}`);
  });
});
