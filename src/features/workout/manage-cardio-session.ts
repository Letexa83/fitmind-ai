import type { SQLiteDatabase } from 'expo-sqlite';

import {
  deleteCardioIntervalsBySession,
  insertCardioInterval,
  listCardioIntervalsBySession,
} from '@/database/repositories/cardio-intervals-repository';
import { updateCardioSession } from '@/database/repositories/cardio-sessions-repository';
import { ensurePlannedCardioSessionForItem } from '@/features/workout/create-cardio-session';
import { recalculateCardioItemCompletionStatus } from '@/features/workout/recalculate-cardio-item-status';
import {
  getWorkoutItem,
  updateWorkoutItem,
} from '@/database/repositories/workout-items-repository';
import { getWorkoutSession } from '@/database/repositories/workout-sessions-repository';
import { appendWorkoutSessionEvent } from '@/database/repositories/workout-session-events-repository';
import {
  cardioActualParamsSchema,
  sumSegmentTotals,
  type CardioActualParams,
  type CardioIntervalDraft,
} from '@/domain/workout/cardio-params';
import type { CardioTotalsSource } from '@/domain/workout/constants';
import type { CardioInterval, CardioSession } from '@/domain/workout/schemas';
import { CARDIO_SEGMENT_PRESET_LABEL } from '@/domain/workout/constants';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

async function requireMutableCardioItem(
  db: SQLiteDatabase,
  workoutItemId: string,
  mode: 'open' | 'historical' = 'open',
) {
  const item = await getWorkoutItem(db, workoutItemId);
  if (!item) {
    throw new Error('Упражнение сессии не найдено.');
  }
  if (item.loadKind !== 'swimming' && item.loadKind !== 'bike' && item.loadKind !== 'treadmill') {
    throw new Error('Это не кардиоупражнение.');
  }
  if (item.status === 'SKIPPED' || item.status === 'REPLACED') {
    throw new Error('Пропущенное или заменённое упражнение нельзя изменять.');
  }
  const session = await getWorkoutSession(db, item.workoutSessionId);
  if (!session) {
    throw new Error('Тренировка не найдена.');
  }
  if (mode === 'open') {
    if (session.status !== 'IN_PROGRESS' && session.status !== 'PAUSED') {
      throw new Error('Изменять кардио можно только в незавершённой тренировке.');
    }
  } else {
    const { assertHistoricalEditAllowed } = await import(
      '@/features/workout/historical-edit'
    );
    await assertHistoricalEditAllowed(db, session.id);
  }
  const cardio = await ensurePlannedCardioSessionForItem(db, item);
  if (!cardio) {
    throw new Error('Кардиосессия не найдена.');
  }
  return { item, session, cardio };
}

function applySegmentTotalsToActual(
  actual: CardioActualParams,
  intervals: readonly CardioIntervalDraft[],
  totalsSource: CardioTotalsSource,
): CardioActualParams {
  if (totalsSource !== 'SEGMENTS' || actual.kind !== 'swimming') {
    return actual;
  }
  const totals = sumSegmentTotals(intervals);
  return {
    ...actual,
    distanceMeters: totals.distanceMeters,
    durationSeconds: totals.durationSeconds,
  };
}

function titleForDraft(draft: CardioIntervalDraft): string | null {
  if (draft.title?.trim()) {
    return draft.title.trim();
  }
  if (draft.preset) {
    return CARDIO_SEGMENT_PRESET_LABEL[draft.preset];
  }
  return null;
}

/**
 * Подтверждает или обновляет фактический кардиорезультат.
 * Не завершает упражнение и не стартует таймер отдыха.
 * Идемпотентно обновляет существующий cardio_session (без второго id).
 */
export async function confirmCardioSession(
  db: SQLiteDatabase,
  input: {
    workoutItemId: string;
    actual: CardioActualParams;
    totalsSource?: CardioTotalsSource;
    intervals?: readonly CardioIntervalDraft[];
    /** historical — правка завершённой сессии без reopen. */
    mode?: 'open' | 'historical';
    now?: string;
  },
): Promise<{ cardio: CardioSession; intervals: CardioInterval[] }> {
  const now = input.now ?? nowIsoUtc();
  const mode = input.mode ?? 'open';
  const { item, session, cardio } = await requireMutableCardioItem(
    db,
    input.workoutItemId,
    mode,
  );

  if (input.actual.kind !== cardio.loadKind) {
    throw new Error('Тип кардио не совпадает с упражнением.');
  }

  const totalsSource = input.totalsSource ?? cardio.totalsSource;
  const intervals = input.intervals ?? [];
  if (totalsSource === 'SEGMENTS' && cardio.loadKind !== 'swimming') {
    throw new Error('Режим сегментов доступен только для плавания.');
  }
  if (totalsSource === 'SEGMENTS' && intervals.length === 0) {
    throw new Error('Добавьте хотя бы один сегмент или выберите общий результат.');
  }

  const withTotals = applySegmentTotalsToActual(input.actual, intervals, totalsSource);
  const parsedActual = cardioActualParamsSchema.parse(withTotals);

  let updated = cardio;
  let savedIntervals: CardioInterval[] = [];

  await db.withTransactionAsync(async () => {
    if (cardio.loadKind === 'swimming') {
      await deleteCardioIntervalsBySession(db, cardio.id);
      if (totalsSource === 'SEGMENTS' || intervals.length > 0) {
        for (const [index, draft] of intervals.entries()) {
          const row = await insertCardioInterval(db, {
            id: draft.id ?? createId(),
            cardioSessionId: cardio.id,
            sortOrder: draft.sortOrder ?? index,
            title: titleForDraft(draft),
            distanceMeters: draft.distanceMeters,
            durationSeconds: draft.durationSeconds,
            stroke: draft.stroke,
            intensity: draft.intensity,
            fatigue: draft.fatigue,
            comment: draft.comment,
            createdAt: now,
            updatedAt: now,
          });
          savedIntervals.push(row);
        }
      }
    }

    updated = await updateCardioSession(db, {
      ...cardio,
      actualParamsJson: JSON.stringify(parsedActual),
      totalsSource,
      status: 'CONFIRMED',
      performedAt: cardio.performedAt ?? now,
      comment: parsedActual.comment,
      updatedAt: now,
    });

    if (item.status === 'NOT_STARTED') {
      await updateWorkoutItem(db, {
        ...item,
        status: 'IN_PROGRESS',
        // Факт только в cardio_sessions — не дублируем в item.actualParamsJson.
        actualParamsJson: null,
        updatedAt: now,
      });
    }

    await appendWorkoutSessionEvent(db, {
      id: createId(),
      workoutSessionId: session.id,
      eventType: mode === 'historical' ? 'MANUAL_EDIT' : 'CARDIO_SAVED',
      occurredAt: now,
      payloadJson: JSON.stringify({
        kind: mode === 'historical' ? 'HISTORY_EDITED' : undefined,
        entityKind: 'cardio_session',
        entityId: cardio.id,
        workoutItemId: item.id,
        cardioSessionId: cardio.id,
        loadKind: cardio.loadKind,
        totalsSource,
        previousStatus: cardio.status,
        previousValues: { actualParamsJson: cardio.actualParamsJson },
        nextValues: { actualParamsJson: JSON.stringify(parsedActual) },
      }),
      comment: null,
      createdAt: now,
    });
  });

  if (savedIntervals.length === 0 && cardio.loadKind === 'swimming') {
    savedIntervals = await listCardioIntervalsBySession(db, cardio.id);
  }

  // После правки факта пересчитать PARTIAL/COMPLETED без массовой перезаписи истории.
  if (item.status === 'PARTIAL' || item.status === 'COMPLETED') {
    await recalculateCardioItemCompletionStatus(db, item.id, now);
  }

  if (mode === 'historical') {
    const { recalculateTerminalSessionAfterHistoricalEdit } = await import(
      '@/features/workout/historical-edit'
    );
    await recalculateTerminalSessionAfterHistoricalEdit(db, session.id, now);
  }

  return { cardio: updated, intervals: savedIntervals };
}

/**
 * Явная смена источника итогов без потери подтверждённого факта.
 * При конфликте вызывающий UI показывает различие до вызова.
 */
export async function setCardioTotalsSource(
  db: SQLiteDatabase,
  input: {
    workoutItemId: string;
    totalsSource: CardioTotalsSource;
    /** Если true и SEGMENTS — перезаписать aggregate из сегментов. */
    applySegmentTotals?: boolean;
    now?: string;
  },
): Promise<CardioSession> {
  const now = input.now ?? nowIsoUtc();
  const { cardio } = await requireMutableCardioItem(db, input.workoutItemId, 'open');
  if (input.totalsSource === 'SEGMENTS' && cardio.loadKind !== 'swimming') {
    throw new Error('Режим сегментов доступен только для плавания.');
  }

  let actual = cardioActualParamsSchema.parse(JSON.parse(cardio.actualParamsJson));
  if (input.totalsSource === 'SEGMENTS' && input.applySegmentTotals && actual.kind === 'swimming') {
    const intervals = await listCardioIntervalsBySession(db, cardio.id);
    const totals = sumSegmentTotals(intervals);
    actual = {
      ...actual,
      distanceMeters: totals.distanceMeters,
      durationSeconds: totals.durationSeconds,
    };
  }

  return updateCardioSession(db, {
    ...cardio,
    totalsSource: input.totalsSource,
    actualParamsJson: JSON.stringify(actual),
    updatedAt: now,
  });
}
