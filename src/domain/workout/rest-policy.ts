import { z } from 'zod';

import type { AppSettings } from '@/domain/settings/schemas';
import type { StrengthSetType } from '@/domain/workout/constants';

/** Политика отдыха: null в поле = наследовать с вышестоящего уровня. */
export const restPolicySchema = z.object({
  autoStartRestTimer: z.boolean().nullable(),
  workingRestSeconds: z.number().int().min(15).max(3600).nullable(),
  warmupRestSeconds: z.number().int().min(15).max(3600).nullable(),
});

export type RestPolicy = z.infer<typeof restPolicySchema>;

export const EMPTY_REST_POLICY: RestPolicy = {
  autoStartRestTimer: null,
  workingRestSeconds: null,
  warmupRestSeconds: null,
};

export type ResolvedRestSettings = {
  autoStart: boolean;
  durationSeconds: number;
  workingRestSeconds: number;
  warmupRestSeconds: number;
  /** Откуда взята длительность для текущего типа подхода. */
  durationSource: 'session' | 'exercise' | 'program' | 'app';
  autoStartSource: 'session' | 'exercise' | 'program' | 'app';
};

export type RestResolveInput = {
  app: Pick<
    AppSettings,
    | 'defaultRestSeconds'
    | 'defaultWarmupRestSeconds'
    | 'autoStartRestTimer'
    | 'autoStartRestAfterLastPlanned'
  >;
  /** Политика из снимка/версии программы; для свободной — null. */
  program: RestPolicy | null;
  /** Переопределения упражнения в программе (strength params). */
  exercise: {
    restSeconds?: number | null;
    warmupRestSeconds?: number | null;
    autoStartRestTimer?: boolean | null;
  } | null;
  /** Переопределение только на текущую сессию (не пишет в программу). */
  session: RestPolicy | null;
  setType: StrengthSetType;
  /**
   * Именно сейчас подтвердили последний плановый рабочий (confirmed === plan),
   * а не дополнительный сверх плана. Дополнительные подходы сюда не попадают.
   */
  isLastPlannedWorkingSet: boolean;
};

function pickDuration(
  setType: StrengthSetType,
  layers: {
    session: RestPolicy | null;
    exercise: RestResolveInput['exercise'];
    program: RestPolicy | null;
    app: RestResolveInput['app'];
  },
): { seconds: number; source: ResolvedRestSettings['durationSource'] } {
  const working = setType === 'WORKING';
  if (working) {
    if (layers.session?.workingRestSeconds != null) {
      return { seconds: layers.session.workingRestSeconds, source: 'session' };
    }
    if (layers.exercise?.restSeconds != null && layers.exercise.restSeconds > 0) {
      return { seconds: layers.exercise.restSeconds, source: 'exercise' };
    }
    if (layers.program?.workingRestSeconds != null) {
      return { seconds: layers.program.workingRestSeconds, source: 'program' };
    }
    return { seconds: Math.max(15, layers.app.defaultRestSeconds), source: 'app' };
  }
  if (layers.session?.warmupRestSeconds != null) {
    return { seconds: layers.session.warmupRestSeconds, source: 'session' };
  }
  if (layers.exercise?.warmupRestSeconds != null && layers.exercise.warmupRestSeconds > 0) {
    return { seconds: layers.exercise.warmupRestSeconds, source: 'exercise' };
  }
  if (layers.program?.warmupRestSeconds != null) {
    return { seconds: layers.program.warmupRestSeconds, source: 'program' };
  }
  return { seconds: Math.max(15, layers.app.defaultWarmupRestSeconds), source: 'app' };
}

function pickAutoStart(layers: {
  session: RestPolicy | null;
  exercise: RestResolveInput['exercise'];
  program: RestPolicy | null;
  app: RestResolveInput['app'];
}): { value: boolean; source: ResolvedRestSettings['autoStartSource'] } {
  if (layers.session?.autoStartRestTimer !== null && layers.session?.autoStartRestTimer !== undefined) {
    return { value: layers.session.autoStartRestTimer, source: 'session' };
  }
  if (
    layers.exercise?.autoStartRestTimer !== null &&
    layers.exercise?.autoStartRestTimer !== undefined
  ) {
    return { value: layers.exercise.autoStartRestTimer, source: 'exercise' };
  }
  if (layers.program?.autoStartRestTimer !== null && layers.program?.autoStartRestTimer !== undefined) {
    return { value: layers.program.autoStartRestTimer, source: 'program' };
  }
  return { value: layers.app.autoStartRestTimer, source: 'app' };
}

/**
 * Иерархия: сессия → упражнение в программе → программа → приложение.
 */
export function resolveRestSettings(input: RestResolveInput): ResolvedRestSettings {
  const layers = {
    session: input.session,
    exercise: input.exercise,
    program: input.program,
    app: input.app,
  };
  const working = pickDuration('WORKING', layers);
  const warmup = pickDuration('WARMUP', layers);
  const current = pickDuration(input.setType, layers);
  const auto = pickAutoStart(layers);

  let autoStart = auto.value;
  // Опция «не запускать после последнего планового» не действует на доп. подходы.
  if (input.isLastPlannedWorkingSet && !input.app.autoStartRestAfterLastPlanned) {
    autoStart = false;
  }

  return {
    autoStart,
    durationSeconds: current.seconds,
    workingRestSeconds: working.seconds,
    warmupRestSeconds: warmup.seconds,
    durationSource: current.source,
    autoStartSource: auto.source,
  };
}

export function parseRestPolicyJson(raw: string | null | undefined): RestPolicy | null {
  if (!raw || raw.trim().length === 0) {
    return null;
  }
  try {
    const parsed = restPolicySchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function serializeRestPolicy(policy: RestPolicy | null): string | null {
  if (!policy) {
    return null;
  }
  if (
    policy.autoStartRestTimer === null &&
    policy.workingRestSeconds === null &&
    policy.warmupRestSeconds === null
  ) {
    return null;
  }
  return JSON.stringify(restPolicySchema.parse(policy));
}

export function formatRestSourceLabel(
  source: ResolvedRestSettings['durationSource'] | ResolvedRestSettings['autoStartSource'],
): string {
  switch (source) {
    case 'session':
      return 'на эту тренировку';
    case 'exercise':
      return 'упражнение';
    case 'program':
      return 'программа';
    case 'app':
      return 'общие настройки';
  }
}
