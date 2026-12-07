import { z } from 'zod';

import { PROGRAM_SCHEDULE_MODES } from '@/domain/programs/constants';
import { PLANNING_CYCLE_STATUSES } from '@/domain/planning/constants';

const optionalText = (max: number) => z.string().trim().max(max).nullable();
const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Снимок регулярного расписания цикла (дни недели по logical_template_id). */
export const scheduleSnapshotSchema = z.object({
  templates: z.array(
    z.object({
      logicalTemplateId: z.string().uuid(),
      name: z.string().trim().min(1).max(200),
      weekdays: z.array(z.number().int().min(0).max(6)).max(7),
    }),
  ),
});

export const planningCycleSchema = z.object({
  id: z.string().uuid(),
  programId: z.string().uuid(),
  sourceProgramVersionId: z.string().uuid(),
  cycleNumber: z.number().int().min(1).max(100000),
  startDate: localDateSchema,
  endDate: localDateSchema.nullable(),
  durationDays: z.number().int().min(1).max(730).nullable(),
  scheduleMode: z.enum(PROGRAM_SCHEDULE_MODES),
  scheduleSnapshotJson: z.string().min(2).max(20000),
  targetWorkoutsPerWeek: z.number().int().min(1).max(14),
  status: z.enum(PLANNING_CYCLE_STATUSES),
  isLegacy: z.boolean(),
  publishedAt: z.string().min(1).nullable(),
  comment: optionalText(2000),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type ScheduleSnapshot = z.infer<typeof scheduleSnapshotSchema>;
export type PlanningCycle = z.infer<typeof planningCycleSchema>;

export function parseScheduleSnapshot(json: string): ScheduleSnapshot {
  return scheduleSnapshotSchema.parse(JSON.parse(json));
}

export function serializeScheduleSnapshot(snapshot: ScheduleSnapshot): string {
  return JSON.stringify(scheduleSnapshotSchema.parse(snapshot));
}
