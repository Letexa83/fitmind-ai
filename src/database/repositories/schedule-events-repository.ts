import type { SQLiteDatabase } from 'expo-sqlite';

import { parseStoredRow, toDbFlag } from '@/database/repositories/row-parse';
import { rethrowConstraint } from '@/database/repositories/sqlite-errors';
import { getScheduledWorkout } from '@/database/repositories/scheduled-workouts-repository';
import { getScheduleChangeReason } from '@/database/repositories/schedule-reasons-repository';
import {
  scheduleEventReasonListSchema,
  scheduleEventReasonSchema,
  scheduleEventSchema,
  type ScheduleEvent,
  type ScheduleEventReason,
  type ScheduleEventReasonInput,
} from '@/domain/schedule/schemas';

type EventRow = {
  id: string;
  scheduled_workout_id: string;
  event_type: string;
  source: string;
  occurred_at: string;
  from_local_date: string | null;
  to_local_date: string | null;
  from_status: string | null;
  to_status: string | null;
  from_logical_template_id: string | null;
  to_logical_template_id: string | null;
  from_program_version_id: string | null;
  to_program_version_id: string | null;
  from_sequence_index: number | null;
  to_sequence_index: number | null;
  comment: string | null;
  created_at: string;
};

type ReasonLinkRow = {
  id: string;
  event_id: string;
  reason_id: string;
  is_primary: number;
  code_snapshot: string;
  name_snapshot: string;
  category_snapshot: string;
  created_at: string;
};

function mapEvent(row: EventRow): ScheduleEvent {
  return parseStoredRow(
    scheduleEventSchema,
    {
      id: row.id,
      scheduledWorkoutId: row.scheduled_workout_id,
      eventType: row.event_type,
      source: row.source,
      occurredAt: row.occurred_at,
      fromLocalDate: row.from_local_date,
      toLocalDate: row.to_local_date,
      fromStatus: row.from_status,
      toStatus: row.to_status,
      fromLogicalTemplateId: row.from_logical_template_id,
      toLogicalTemplateId: row.to_logical_template_id,
      fromProgramVersionId: row.from_program_version_id,
      toProgramVersionId: row.to_program_version_id,
      fromSequenceIndex: row.from_sequence_index,
      toSequenceIndex: row.to_sequence_index,
      comment: row.comment,
      createdAt: row.created_at,
    },
    'событие расписания',
  );
}

function mapReasonLink(row: ReasonLinkRow): ScheduleEventReason {
  return parseStoredRow(
    scheduleEventReasonSchema,
    {
      id: row.id,
      eventId: row.event_id,
      reasonId: row.reason_id,
      isPrimary: row.is_primary === 1,
      codeSnapshot: row.code_snapshot,
      nameSnapshot: row.name_snapshot,
      categorySnapshot: row.category_snapshot,
      createdAt: row.created_at,
    },
    'причина события',
  );
}

export async function listScheduleEvents(
  db: SQLiteDatabase,
  scheduledWorkoutId: string,
): Promise<ScheduleEvent[]> {
  const rows = await db.getAllAsync<EventRow>(
    `SELECT * FROM workout_schedule_events
     WHERE scheduled_workout_id = ?
     ORDER BY occurred_at ASC, created_at ASC`,
    scheduledWorkoutId,
  );
  return rows.map(mapEvent);
}

export async function listScheduleEventReasons(
  db: SQLiteDatabase,
  eventId: string,
): Promise<ScheduleEventReason[]> {
  const rows = await db.getAllAsync<ReasonLinkRow>(
    `SELECT * FROM workout_schedule_event_reasons
     WHERE event_id = ?
     ORDER BY is_primary DESC, created_at ASC`,
    eventId,
  );
  return rows.map(mapReasonLink);
}

/**
 * Журнал событий только пополняется. Обновление и удаление записей не предусмотрены.
 * Название и категория причины сохраняются снимком на момент события.
 */
export async function insertScheduleEvent(
  db: SQLiteDatabase,
  event: ScheduleEvent,
  reasonInputs: readonly ScheduleEventReasonInput[],
): Promise<ScheduleEventReason[]> {
  const parsedEvent = scheduleEventSchema.parse(event);
  const parsedReasons = scheduleEventReasonListSchema.parse([...reasonInputs]);
  const workout = await getScheduledWorkout(db, parsedEvent.scheduledWorkoutId);
  if (!workout) {
    throw new Error('Запланированная тренировка для события не найдена.');
  }

  const links: ScheduleEventReason[] = [];
  for (const input of parsedReasons) {
    const reason = await getScheduleChangeReason(db, input.reasonId);
    if (!reason) {
      throw new Error('Причина изменения расписания не найдена.');
    }
    if (reason.isArchived) {
      throw new Error('Архивную причину нельзя указать в новом событии.');
    }
    links.push(
      scheduleEventReasonSchema.parse({
        id: input.id,
        eventId: parsedEvent.id,
        reasonId: reason.id,
        isPrimary: input.isPrimary,
        codeSnapshot: reason.code,
        nameSnapshot: reason.name,
        categorySnapshot: reason.category,
        createdAt: parsedEvent.createdAt,
      }),
    );
  }

  // Без собственной транзакции: вызывающие сервисы (отмена, публикация, снятие
  // с публикации) уже открывают withTransactionAsync. Вложенный BEGIN в SQLite
  // даёт "cannot start a transaction within a transaction".
  try {
    await db.runAsync(
      `INSERT INTO workout_schedule_events (
        id, scheduled_workout_id, event_type, source, occurred_at,
        from_local_date, to_local_date, from_status, to_status,
        from_logical_template_id, to_logical_template_id,
        from_program_version_id, to_program_version_id,
        from_sequence_index, to_sequence_index, comment, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      parsedEvent.id,
      parsedEvent.scheduledWorkoutId,
      parsedEvent.eventType,
      parsedEvent.source,
      parsedEvent.occurredAt,
      parsedEvent.fromLocalDate,
      parsedEvent.toLocalDate,
      parsedEvent.fromStatus,
      parsedEvent.toStatus,
      parsedEvent.fromLogicalTemplateId,
      parsedEvent.toLogicalTemplateId,
      parsedEvent.fromProgramVersionId,
      parsedEvent.toProgramVersionId,
      parsedEvent.fromSequenceIndex,
      parsedEvent.toSequenceIndex,
      parsedEvent.comment,
      parsedEvent.createdAt,
    );

    for (const link of links) {
      await db.runAsync(
        `INSERT INTO workout_schedule_event_reasons (
          id, event_id, reason_id, is_primary, code_snapshot, name_snapshot,
          category_snapshot, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        link.id,
        link.eventId,
        link.reasonId,
        toDbFlag(link.isPrimary),
        link.codeSnapshot,
        link.nameSnapshot,
        link.categorySnapshot,
        link.createdAt,
      );
    }
  } catch (error) {
    rethrowConstraint(error, 'Не удалось записать событие расписания и его причины.');
  }

  return links;
}
