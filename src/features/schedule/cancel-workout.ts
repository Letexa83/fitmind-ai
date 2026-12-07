import type { SQLiteDatabase } from 'expo-sqlite';

import { getProgram, updateProgram } from '@/database/repositories/programs-repository';
import {
  getScheduledWorkout,
  updateScheduledWorkout,
} from '@/database/repositories/scheduled-workouts-repository';
import type { ScheduledWorkout } from '@/domain/schedule/schemas';
import {
  appendScheduleEvent,
  type ScheduleReasonChoice,
} from '@/features/schedule/event-draft';
import { assertScheduledWorkoutMutable } from '@/features/workout/protect-history';
import { nowIsoUtc } from '@/utils/datetime';

export type CancelWorkoutInput = {
  scheduledWorkoutId: string;
  reasons?: readonly ScheduleReasonChoice[];
  comment?: string | null;
  /**
   * Для плавающего графика: сдвинуть позицию очереди.
   * По умолчанию очередь не двигается. Для фиксированного графика флаг игнорируется.
   */
  advanceSequence?: boolean;
  now?: string;
};

export async function cancelWorkout(
  db: SQLiteDatabase,
  input: CancelWorkoutInput,
): Promise<ScheduledWorkout> {
  const current = await getScheduledWorkout(db, input.scheduledWorkoutId);
  if (!current) {
    throw new Error('Запланированная тренировка не найдена.');
  }
  if (current.status !== 'PLANNED') {
    throw new Error('Отменить можно только запланированную тренировку.');
  }
  await assertScheduledWorkoutMutable(db, current.id, 'отмену');

  const reasons = input.reasons ?? [];
  if (reasons.length === 0) {
    throw new Error('Выберите основную причину отмены или вариант «Не хочу указывать причину».');
  }
  if (!reasons.some((reason) => reason.isPrimary === true)) {
    throw new Error('Укажите основную причину отмены.');
  }

  const now = input.now ?? nowIsoUtc();
  let updated: ScheduledWorkout = current;

  await db.withTransactionAsync(async () => {
    updated = await updateScheduledWorkout(db, {
      ...current,
      status: 'CANCELLED',
      updatedAt: now,
    });

    await appendScheduleEvent(db, {
      scheduledWorkoutId: updated.id,
      eventType: 'CANCELLED',
      source: 'user',
      now,
      fromLocalDate: current.localDate,
      toLocalDate: current.localDate,
      fromStatus: 'PLANNED',
      toStatus: 'CANCELLED',
      reasons,
      comment: input.comment,
    });

    if (input.advanceSequence === true) {
      await advanceFloatingSequence(db, current.programId, updated.id, now);
    }
  });

  return updated;
}

async function advanceFloatingSequence(
  db: SQLiteDatabase,
  programId: string,
  scheduledWorkoutId: string,
  now: string,
): Promise<void> {
  const program = await getProgram(db, programId);
  if (!program || program.scheduleMode !== 'floating') {
    return;
  }
  if (program.sequencePosition >= 10000) {
    throw new Error('Очередь плавающего графика уже в конце.');
  }

  const nextPosition = program.sequencePosition + 1;
  await updateProgram(db, {
    ...program,
    sequencePosition: nextPosition,
    updatedAt: now,
  });
  await appendScheduleEvent(db, {
    scheduledWorkoutId,
    eventType: 'SEQUENCE_ADVANCED',
    source: 'user',
    now,
    fromSequenceIndex: program.sequencePosition,
    toSequenceIndex: nextPosition,
  });
}
