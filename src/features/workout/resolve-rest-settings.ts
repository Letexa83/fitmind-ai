import type { SQLiteDatabase } from 'expo-sqlite';

import { getAppSettings } from '@/database/repositories/settings-repository';
import { planLoadParamsSchema } from '@/domain/programs/load-params';
import type { StrengthSetType } from '@/domain/workout/constants';
import {
  EMPTY_REST_POLICY,
  parseRestPolicyJson,
  resolveRestSettings,
  type ResolvedRestSettings,
  type RestPolicy,
} from '@/domain/workout/rest-policy';
import type { PlanSnapshot, WorkoutItem, WorkoutSession } from '@/domain/workout/schemas';

const SESSION_REST_KEY = 'sessionRestPolicy';

export function readSessionRestOverride(item: WorkoutItem): RestPolicy | null {
  if (!item.actualParamsJson) {
    return null;
  }
  try {
    const parsed = JSON.parse(item.actualParamsJson) as Record<string, unknown>;
    const raw = parsed[SESSION_REST_KEY];
    if (!raw || typeof raw !== 'object') {
      return null;
    }
    return parseRestPolicyJson(JSON.stringify(raw));
  } catch {
    return null;
  }
}

export function writeSessionRestOverrideJson(
  existingActualParamsJson: string | null,
  policy: RestPolicy | null,
): string {
  let base: Record<string, unknown> = {};
  if (existingActualParamsJson) {
    try {
      const parsed = JSON.parse(existingActualParamsJson);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        base = parsed as Record<string, unknown>;
      }
    } catch {
      base = {};
    }
  }
  if (
    !policy ||
    (policy.autoStartRestTimer === null &&
      policy.workingRestSeconds === null &&
      policy.warmupRestSeconds === null)
  ) {
    delete base[SESSION_REST_KEY];
  } else {
    base[SESSION_REST_KEY] = policy;
  }
  return JSON.stringify(base);
}

export function programRestFromSnapshot(snapshot: PlanSnapshot): RestPolicy | null {
  if (snapshot.restPolicy === undefined) {
    return null;
  }
  return snapshot.restPolicy;
}

export function exerciseRestFromPlanParams(planParamsJson: string): {
  restSeconds: number | null;
  warmupRestSeconds: number | null;
  autoStartRestTimer: boolean | null;
} | null {
  try {
    const parsed = planLoadParamsSchema.safeParse(JSON.parse(planParamsJson));
    if (!parsed.success || parsed.data.kind !== 'strength') {
      return null;
    }
    return {
      restSeconds: parsed.data.restSeconds,
      warmupRestSeconds: parsed.data.warmupRestSeconds ?? null,
      autoStartRestTimer: parsed.data.autoStartRestTimer ?? null,
    };
  } catch {
    return null;
  }
}

export async function resolveRestForWorkoutItem(
  db: SQLiteDatabase,
  input: {
    session: WorkoutSession;
    item: WorkoutItem;
    setType: StrengthSetType;
    isLastPlannedWorkingSet: boolean;
  },
): Promise<ResolvedRestSettings> {
  const app = await getAppSettings(db);
  return resolveRestSettings({
    app,
    program: programRestFromSnapshot(input.session.planSnapshot),
    exercise: exerciseRestFromPlanParams(input.item.planParamsJson),
    session: readSessionRestOverride(input.item),
    setType: input.setType,
    isLastPlannedWorkingSet: input.isLastPlannedWorkingSet,
  });
}

export function describeInheritedRest(
  resolved: ResolvedRestSettings,
): string {
  return `Факт: раб. ${resolved.workingRestSeconds} с · разм. ${resolved.warmupRestSeconds} с`;
}

export { EMPTY_REST_POLICY };
