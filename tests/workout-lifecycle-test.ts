import {
  canTransitionWorkoutSession,
  isOpenWorkoutSessionStatus,
  openGuardForStatus,
  resolveCompletionStatus,
} from '@/domain/workout/lifecycle';
import { PLAN_SNAPSHOT_SCHEMA_VERSION } from '@/domain/workout/constants';
import { planSnapshotSchema } from '@/domain/workout/schemas';
import {
  ACTIVE_FUTURE_STATUSES,
  statusesForQueryMode,
  WORKING_CALENDAR_STATUSES,
} from '@/domain/schedule/query-modes';
import { scheduleStatusBlocksMutation } from '@/features/workout/protect-history';

describe('жизненный цикл фактической тренировки', () => {
  test('открытые статусы и open_guard согласованы', () => {
    expect(isOpenWorkoutSessionStatus('IN_PROGRESS')).toBe(true);
    expect(isOpenWorkoutSessionStatus('PAUSED')).toBe(true);
    expect(isOpenWorkoutSessionStatus('COMPLETED')).toBe(false);
    expect(openGuardForStatus('IN_PROGRESS')).toBe(1);
    expect(openGuardForStatus('COMPLETED')).toBeNull();
  });

  test('запрещены недопустимые и повторные переходы', () => {
    expect(canTransitionWorkoutSession('IN_PROGRESS', 'PAUSED')).toBe(true);
    expect(canTransitionWorkoutSession('PAUSED', 'IN_PROGRESS')).toBe(true);
    // COMPLETED → IN_PROGRESS разрешён только через явный reopen (см. assertCanReopen)
    expect(canTransitionWorkoutSession('COMPLETED', 'IN_PROGRESS')).toBe(true);
    expect(canTransitionWorkoutSession('IN_PROGRESS', 'IN_PROGRESS')).toBe(false);
    expect(canTransitionWorkoutSession('DISCARDED', 'COMPLETED')).toBe(false);
    expect(canTransitionWorkoutSession('DISCARDED', 'IN_PROGRESS')).toBe(false);
  });

  test('свободная тренировка без плана завершается полностью при наличии факта', () => {
    expect(
      resolveCompletionStatus({
        source: 'FREE',
        hasConfirmedResults: true,
        plannedItemCount: 0,
        completedPlannedCount: 0,
        partialOrSkippedPlannedCount: 0,
      }),
    ).toBe('COMPLETED');
  });

  test('запланированная с пропусками — частичное завершение', () => {
    expect(
      resolveCompletionStatus({
        source: 'SCHEDULED',
        hasConfirmedResults: true,
        plannedItemCount: 3,
        completedPlannedCount: 1,
        partialOrSkippedPlannedCount: 2,
      }),
    ).toBe('PARTIALLY_COMPLETED');
  });

  test('прерывание без результатов запрещено', () => {
    expect(() =>
      resolveCompletionStatus({
        source: 'SCHEDULED',
        hasConfirmedResults: false,
        plannedItemCount: 2,
        completedPlannedCount: 0,
        partialOrSkippedPlannedCount: 2,
        abandon: true,
      }),
    ).toThrow(/аннулирование/i);
  });

  test('снимок плана требует schemaVersion', () => {
    const parsed = planSnapshotSchema.parse({
      schemaVersion: PLAN_SNAPSHOT_SCHEMA_VERSION,
      capturedAt: '2026-12-07T10:00:00.000Z',
      programId: null,
      programName: null,
      programVersionId: null,
      programVersionNumber: null,
      planningCycleId: null,
      planningCycleNumber: null,
      workoutTemplateId: null,
      logicalTemplateId: null,
      templateName: null,
      scheduledWorkoutId: null,
      scheduledLocalDate: null,
      items: [],
    });
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.items).toEqual([]);
  });
});

describe('календарь после этапа 4.1', () => {
  test('WORKING включает PARTIALLY_COMPLETED и ABANDONED', () => {
    expect(WORKING_CALENDAR_STATUSES).toEqual(
      expect.arrayContaining(['PARTIALLY_COMPLETED', 'ABANDONED', 'COMPLETED']),
    );
    expect(statusesForQueryMode('WORKING')).toEqual(WORKING_CALENDAR_STATUSES);
  });

  test('ACTIVE_FUTURE не считает частичные и прерванные предстоящими', () => {
    expect(ACTIVE_FUTURE_STATUSES).toEqual(['PLANNED', 'IN_PROGRESS']);
    expect(ACTIVE_FUTURE_STATUSES).not.toContain('PARTIALLY_COMPLETED');
    expect(ACTIVE_FUTURE_STATUSES).not.toContain('ABANDONED');
  });

  test('мутации календаря блокируются для факта', () => {
    expect(scheduleStatusBlocksMutation('IN_PROGRESS')).toBe(true);
    expect(scheduleStatusBlocksMutation('PARTIALLY_COMPLETED')).toBe(true);
    expect(scheduleStatusBlocksMutation('ABANDONED')).toBe(true);
    expect(scheduleStatusBlocksMutation('PLANNED')).toBe(false);
    expect(scheduleStatusBlocksMutation('MISSED')).toBe(false);
  });
});
