jest.mock('@/database/repositories/cardio-sessions-repository', () => ({
  getCardioSessionByWorkoutItem: jest.fn(),
  insertCardioSession: jest.fn(async (_db: unknown, session: unknown) => session),
}));

import {
  getCardioSessionByWorkoutItem,
  insertCardioSession,
} from '@/database/repositories/cardio-sessions-repository';
import { ensurePlannedCardioSessionForItem } from '@/features/workout/create-cardio-session';
import type { WorkoutItem } from '@/domain/workout/schemas';

const getByItem = getCardioSessionByWorkoutItem as jest.MockedFunction<
  typeof getCardioSessionByWorkoutItem
>;
const insert = insertCardioSession as jest.MockedFunction<typeof insertCardioSession>;

function cardioItem(overrides: Partial<WorkoutItem> = {}): WorkoutItem {
  return {
    id: 'item-swim-1',
    workoutSessionId: 'session-1',
    exerciseId: 'ex-1',
    equipmentId: null,
    sourceTemplateItemId: null,
    logicalItemId: 'logical-1',
    exerciseNameSnapshot: 'Плавание брассом',
    loadKind: 'swimming',
    muscleGroupsJson: '[]',
    equipmentSnapshotJson: null,
    planParamsJson: JSON.stringify({
      kind: 'swimming',
      distanceMeters: 1200,
      durationSeconds: null,
      poolLengthMeters: 25,
      stroke: 'breaststroke',
      targetIntensity: null,
      notes: null,
    }),
    actualParamsJson: null,
    planSortOrder: 0,
    actualSortOrder: 0,
    status: 'NOT_STARTED',
    addSource: 'FROM_PLAN',
    skipOrReplaceReason: null,
    comment: null,
    replacesItemId: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('ensurePlannedCardioSessionForItem', () => {
  beforeEach(() => {
    getByItem.mockReset();
    insert.mockClear();
  });

  test('силовое упражнение → null без записи', async () => {
    const result = await ensurePlannedCardioSessionForItem(
      {} as never,
      cardioItem({ loadKind: 'strength', exerciseNameSnapshot: 'Жим' }),
    );
    expect(result).toBeNull();
    expect(getByItem).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  test('существующая cardio_session не дублируется', async () => {
    const existing = {
      id: 'cardio-1',
      workoutItemId: 'item-swim-1',
      loadKind: 'swimming' as const,
      planParamsJson: '{}',
      actualParamsJson: '{}',
      totalsSource: 'AGGREGATE' as const,
      status: 'PLANNED' as const,
      performedAt: null,
      comment: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    getByItem.mockResolvedValue(existing);

    const result = await ensurePlannedCardioSessionForItem({} as never, cardioItem());
    expect(result).toEqual(existing);
    expect(insert).not.toHaveBeenCalled();
  });

  test('отсутствие cardio_session → создаёт PLANNED', async () => {
    getByItem.mockResolvedValue(null);

    const result = await ensurePlannedCardioSessionForItem(
      {} as never,
      cardioItem(),
      '2026-03-07T12:00:00.000Z',
    );

    expect(insert).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      workoutItemId: 'item-swim-1',
      loadKind: 'swimming',
      status: 'PLANNED',
      totalsSource: 'AGGREGATE',
      createdAt: '2026-03-07T12:00:00.000Z',
    });
  });
});
