import type { SQLiteDatabase } from 'expo-sqlite';

import { insertScheduleEvent } from '@/database/repositories/schedule-events-repository';
import type { ScheduleEventSource, ScheduleEventType, ScheduleStatus } from '@/domain/schedule/constants';
import {
  scheduleEventSchema,
  type ScheduleEventReasonInput,
} from '@/domain/schedule/schemas';
import { createId } from '@/utils/id';

export type ScheduleReasonChoice = {
  reasonId: string;
  isPrimary?: boolean;
};

export function normalizeScheduleComment(comment: string | null | undefined): string | null {
  if (comment === undefined || comment === null) {
    return null;
  }
  const trimmed = comment.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function buildReasonInputs(
  choices: readonly ScheduleReasonChoice[] | undefined,
): ScheduleEventReasonInput[] {
  const unique: ScheduleReasonChoice[] = [];
  const seen = new Set<string>();
  for (const choice of choices ?? []) {
    if (seen.has(choice.reasonId)) {
      continue;
    }
    seen.add(choice.reasonId);
    unique.push(choice);
  }

  return unique.map((choice) => ({
    id: createId(),
    reasonId: choice.reasonId,
    isPrimary: choice.isPrimary === true,
  }));
}

type AppendScheduleEventInput = {
  scheduledWorkoutId: string;
  eventType: ScheduleEventType;
  source: ScheduleEventSource;
  now: string;
  fromLocalDate?: string | null;
  toLocalDate?: string | null;
  fromStatus?: ScheduleStatus | null;
  toStatus?: ScheduleStatus | null;
  fromLogicalTemplateId?: string | null;
  toLogicalTemplateId?: string | null;
  fromProgramVersionId?: string | null;
  toProgramVersionId?: string | null;
  fromSequenceIndex?: number | null;
  toSequenceIndex?: number | null;
  comment?: string | null;
  reasons?: readonly ScheduleReasonChoice[];
};

export async function appendScheduleEvent(
  db: SQLiteDatabase,
  input: AppendScheduleEventInput,
): Promise<void> {
  const event = scheduleEventSchema.parse({
    id: createId(),
    scheduledWorkoutId: input.scheduledWorkoutId,
    eventType: input.eventType,
    source: input.source,
    occurredAt: input.now,
    fromLocalDate: input.fromLocalDate ?? null,
    toLocalDate: input.toLocalDate ?? null,
    fromStatus: input.fromStatus ?? null,
    toStatus: input.toStatus ?? null,
    fromLogicalTemplateId: input.fromLogicalTemplateId ?? null,
    toLogicalTemplateId: input.toLogicalTemplateId ?? null,
    fromProgramVersionId: input.fromProgramVersionId ?? null,
    toProgramVersionId: input.toProgramVersionId ?? null,
    fromSequenceIndex: input.fromSequenceIndex ?? null,
    toSequenceIndex: input.toSequenceIndex ?? null,
    comment: normalizeScheduleComment(input.comment),
    createdAt: input.now,
  });
  await insertScheduleEvent(db, event, buildReasonInputs(input.reasons));
}
