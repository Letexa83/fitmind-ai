import type { SQLiteDatabase } from 'expo-sqlite';

import { getPlanningCycle } from '@/database/repositories/planning-cycles-repository';
import { getProgram } from '@/database/repositories/programs-repository';
import { listScheduledWorkouts } from '@/database/repositories/scheduled-workouts-repository';
import { listWorkoutTemplateItems } from '@/database/repositories/workout-template-items-repository';
import { getWorkoutTemplate } from '@/database/repositories/workout-templates-repository';
import type { ProgramScheduleMode } from '@/domain/programs/constants';
import type { ScheduleQueryMode } from '@/domain/schedule/query-modes';
import type { ScheduledWorkout } from '@/domain/schedule/schemas';
import { describePlanParams } from '@/features/programs/describe-plan-params';

export type ScheduledItemView = {
  id: string;
  name: string;
  summary: string;
};

export type ScheduledWorkoutView = {
  workout: ScheduledWorkout;
  programName: string;
  scheduleMode: ProgramScheduleMode;
  templateName: string;
  cycleNumber: number | null;
  cycleStartDate: string | null;
  cycleEndDate: string | null;
  items: ScheduledItemView[];
};

type CycleInfo = {
  cycleNumber: number | null;
  startDate: string | null;
  endDate: string | null;
};

export async function loadScheduledWorkoutViews(
  db: SQLiteDatabase,
  options: {
    queryMode?: ScheduleQueryMode;
    fromLocalDate: string;
    toLocalDate: string;
    programId?: string;
    planningCycleId?: string;
  },
): Promise<ScheduledWorkoutView[]> {
  const workouts = await listScheduledWorkouts(db, {
    queryMode: options.queryMode ?? 'WORKING',
    fromLocalDate: options.fromLocalDate,
    toLocalDate: options.toLocalDate,
    programId: options.programId,
    planningCycleId: options.planningCycleId,
  });
  return hydrateScheduledWorkouts(db, workouts);
}

export async function hydrateScheduledWorkouts(
  db: SQLiteDatabase,
  workouts: readonly ScheduledWorkout[],
): Promise<ScheduledWorkoutView[]> {
  const programs = new Map<string, { name: string; scheduleMode: ProgramScheduleMode }>();
  const cycles = new Map<string, CycleInfo>();
  const templates = new Map<string, { name: string; items: ScheduledItemView[] }>();
  const views: ScheduledWorkoutView[] = [];

  for (const workout of workouts) {
    let program = programs.get(workout.programId);
    if (!program) {
      const row = await getProgram(db, workout.programId);
      program = {
        name: row?.name ?? 'Программа',
        scheduleMode: row?.scheduleMode ?? 'fixed_weekly',
      };
      programs.set(workout.programId, program);
    }

    let cycleInfo: CycleInfo;
    if (cycles.has(workout.planningCycleId)) {
      cycleInfo = cycles.get(workout.planningCycleId)!;
    } else {
      const cycle = await getPlanningCycle(db, workout.planningCycleId);
      cycleInfo = {
        cycleNumber: cycle?.cycleNumber ?? null,
        startDate: cycle?.startDate ?? null,
        endDate: cycle?.endDate ?? null,
      };
      cycles.set(workout.planningCycleId, cycleInfo);
    }

    let template = templates.get(workout.templateId);
    if (!template) {
      const row = await getWorkoutTemplate(db, workout.templateId);
      const items = row ? await listWorkoutTemplateItems(db, row.id) : [];
      template = {
        name: row?.name ?? 'Тренировка',
        items: items.map((item) => ({
          id: item.id,
          name: item.exerciseNameSnapshot,
          summary: describePlanParams(item.params),
        })),
      };
      templates.set(workout.templateId, template);
    }

    views.push({
      workout,
      programName: program.name,
      scheduleMode: program.scheduleMode,
      templateName: template.name,
      cycleNumber: cycleInfo.cycleNumber,
      cycleStartDate: cycleInfo.startDate,
      cycleEndDate: cycleInfo.endDate,
      items: template.items,
    });
  }

  return views;
}
