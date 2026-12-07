import { z } from 'zod';

const optionalText = (max: number) => z.string().trim().max(max).nullable();

export const readinessPhaseSchema = z.enum(['PRE', 'POST']);
export type ReadinessPhase = z.infer<typeof readinessPhaseSchema>;

/** Субъективная оценка; не медицинское заключение. Все поля необязательны. */
export const readinessLogSchema = z.object({
  id: z.string().uuid(),
  workoutSessionId: z.string().uuid(),
  phase: readinessPhaseSchema,
  sleepHours: z.number().min(0).max(24).nullable(),
  sleepQuality: z.number().int().min(1).max(5).nullable(),
  energyLevel: z.number().int().min(1).max(5).nullable(),
  muscleFatigue: z.number().int().min(1).max(5).nullable(),
  /** null = не ответил; true/false = явный ответ. */
  hasPain: z.boolean().nullable(),
  painLocation: optionalText(200),
  overallFeeling: z.number().int().min(1).max(10).nullable(),
  comment: optionalText(2000),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type ReadinessLog = z.infer<typeof readinessLogSchema>;

export type ReadinessDraft = {
  sleepHours: number | null;
  sleepQuality: number | null;
  energyLevel: number | null;
  muscleFatigue: number | null;
  hasPain: boolean | null;
  painLocation: string;
  overallFeeling: number | null;
  comment: string;
};

export function emptyReadinessDraft(): ReadinessDraft {
  return {
    sleepHours: null,
    sleepQuality: null,
    energyLevel: null,
    muscleFatigue: null,
    hasPain: null,
    painLocation: '',
    overallFeeling: null,
    comment: '',
  };
}

export function readinessDraftFromLog(log: ReadinessLog | null): ReadinessDraft {
  if (!log) {
    return emptyReadinessDraft();
  }
  return {
    sleepHours: log.sleepHours,
    sleepQuality: log.sleepQuality,
    energyLevel: log.energyLevel,
    muscleFatigue: log.muscleFatigue,
    hasPain: log.hasPain,
    painLocation: log.painLocation ?? '',
    overallFeeling: log.overallFeeling,
    comment: log.comment ?? '',
  };
}

export function readinessPreHandledFlagKey(sessionId: string): string {
  return `readiness.pre.handled.${sessionId}`;
}

export function readinessPostHandledFlagKey(sessionId: string): string {
  return `readiness.post.handled.${sessionId}`;
}
