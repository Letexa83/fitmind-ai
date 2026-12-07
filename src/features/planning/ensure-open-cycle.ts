import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getLatestPlanningCycle,
  getNextCycleNumber,
  insertPlanningCycle,
  updatePlanningCycle,
} from '@/database/repositories/planning-cycles-repository';
import { getLatestPublishedProgramVersion } from '@/database/repositories/program-versions-repository';
import { listWorkoutTemplates } from '@/database/repositories/workout-templates-repository';
import {
  serializeScheduleSnapshot,
  type PlanningCycle,
} from '@/domain/planning/schemas';
import type { Program } from '@/domain/programs/schemas';
import { resolvePlanningHorizonDays } from '@/features/schedule/horizon-plan';
import { resolveProgramPeriod } from '@/features/schedule/program-period';
import { createId } from '@/utils/id';
import { nowIsoUtc, toLocalDateString } from '@/utils/datetime';

/**
 * Возвращает открытый (CURRENT/PLANNED) цикл или создаёт новый.
 * Вызывать только из явных действий пользователя (например, ручное
 * назначение слота плавающего графика). Не вызывать из maintenance,
 * activate, focus/AppState и ensureFixedHorizon.
 */
export async function ensureOpenPlanningCycle(
  db: SQLiteDatabase,
  program: Program,
  options: { today?: string; now?: string } = {},
): Promise<PlanningCycle> {
  const today = options.today ?? toLocalDateString();
  const now = options.now ?? nowIsoUtc();
  const latest = await getLatestPlanningCycle(db, program.id);
  if (
    latest &&
    (latest.status === 'CURRENT' || latest.status === 'PLANNED') &&
    (latest.endDate === null || latest.endDate >= today)
  ) {
    return latest;
  }

  const version = await getLatestPublishedProgramVersion(db, program.id);
  if (!version) {
    throw new Error('Опубликуйте программу перед планированием.');
  }
  const templates = await listWorkoutTemplates(db, version.id);
  const durationDays =
    program.durationDays ??
    resolvePlanningHorizonDays({
      durationDays: program.durationDays,
      cycleLengthWeeks: program.cycleLengthWeeks,
    });
  const startDate = program.startDate && program.startDate > today ? program.startDate : today;
  const period = resolveProgramPeriod(startDate, durationDays);
  const cycleNumber = await getNextCycleNumber(db, program.id);

  if (latest && latest.status === 'CURRENT' && latest.endDate !== null && latest.endDate < today) {
    await updatePlanningCycle(db, {
      ...latest,
      status: 'COMPLETED_PERIOD',
      updatedAt: now,
    });
  }

  return insertPlanningCycle(db, {
    id: createId(),
    programId: program.id,
    sourceProgramVersionId: version.id,
    cycleNumber,
    startDate: period.startDate,
    endDate: period.endDate,
    durationDays,
    scheduleMode: program.scheduleMode,
    scheduleSnapshotJson: serializeScheduleSnapshot({
      templates: templates.map((template) => ({
        logicalTemplateId: template.logicalTemplateId,
        name: template.name,
        weekdays: [...template.weekdays],
      })),
    }),
    targetWorkoutsPerWeek: program.targetWorkoutsPerWeek,
    status: period.startDate <= today ? 'CURRENT' : 'PLANNED',
    isLegacy: false,
    publishedAt: now,
    comment: 'Цикл создан автоматически для планирования.',
    createdAt: now,
    updatedAt: now,
  });
}
