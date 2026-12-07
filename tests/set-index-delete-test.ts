import {
  allocateNextSetIndex,
  buildDisplaySetLabels,
  MAX_STRENGTH_SET_INDEX,
  planShiftDownAfterDelete,
  summarizeSetCounts,
} from '@/domain/workout/set-index';

/**
 * Имитация CHECK + UNIQUE для проверки, что промежуточные шаги удаления валидны.
 * Воспроизводит реальную ошибку старого алгоритма (1000+index).
 */
function simulateTable(indexes: number[]) {
  const check = (value: number) => {
    if (value < 1 || value > 100) {
      throw new Error(`CHECK constraint failed: set_index BETWEEN 1 AND 100 (got ${value})`);
    }
  };
  const unique = new Set<number>();
  for (const index of indexes) {
    check(index);
    if (unique.has(index)) {
      throw new Error('UNIQUE constraint failed');
    }
    unique.add(index);
  }
  return {
    delete(index: number) {
      const next = indexes.filter((value) => value !== index);
      indexes.length = 0;
      indexes.push(...next);
    },
    applyShift(from: number, to: number) {
      check(to);
      const pos = indexes.indexOf(from);
      if (pos < 0) {
        throw new Error('from missing');
      }
      if (indexes.includes(to)) {
        throw new Error('UNIQUE constraint failed');
      }
      indexes[pos] = to;
    },
    values: () => [...indexes].sort((a, b) => a - b),
  };
}

describe('удаление подхода и set_index', () => {
  test('старый алгоритм с 1000+ падает на CHECK', () => {
    expect(() => {
      const value = 1000 + 1;
      if (value < 1 || value > 100) {
        throw new Error('CHECK constraint failed: set_index BETWEEN 1 AND 100');
      }
    }).toThrow(/CHECK constraint failed/);
  });

  test('сдвиг вниз после удаления среднего не нарушает CHECK/UNIQUE', () => {
    const table = simulateTable([1, 2, 3, 4, 5]);
    table.delete(3);
    const plan = planShiftDownAfterDelete(table.values(), 3);
    expect(plan).toEqual([
      { from: 4, to: 3 },
      { from: 5, to: 4 },
    ]);
    for (const step of plan) {
      table.applyShift(step.from, step.to);
    }
    expect(table.values()).toEqual([1, 2, 3, 4]);
  });

  test('удаление первого и последнего', () => {
    const first = simulateTable([1, 2, 3]);
    first.delete(1);
    for (const step of planShiftDownAfterDelete(first.values(), 1)) {
      first.applyShift(step.from, step.to);
    }
    expect(first.values()).toEqual([1, 2]);

    const last = simulateTable([1, 2, 3]);
    last.delete(3);
    expect(planShiftDownAfterDelete(last.values(), 3)).toEqual([]);
    expect(last.values()).toEqual([1, 2]);
  });

  test('allocateNextSetIndex уважает лимит 100', () => {
    expect(allocateNextSetIndex([1, 2, 5])).toBe(6);
    expect(() => allocateNextSetIndex([MAX_STRENGTH_SET_INDEX])).toThrow(/лимит подходов/i);
  });

  test('пользовательские метки Р1 / 1,2 и счётчики без 5/4', () => {
    const labels = buildDisplaySetLabels([
      { id: 'w1', setType: 'WARMUP', setIndex: 1 },
      { id: 'a', setType: 'WORKING', setIndex: 2 },
      { id: 'b', setType: 'WORKING', setIndex: 3 },
      { id: 'c', setType: 'WORKING', setIndex: 4 },
      { id: 'd', setType: 'WORKING', setIndex: 5 },
    ]);
    expect(labels.get('w1')).toBe('Р1');
    expect(labels.get('a')).toBe('1');
    expect(labels.get('d')).toBe('4');

    const summary = summarizeSetCounts(
      [
        { setType: 'WARMUP', status: 'CONFIRMED' },
        { setType: 'WORKING', status: 'CONFIRMED' },
        { setType: 'WORKING', status: 'CONFIRMED' },
        { setType: 'WORKING', status: 'CONFIRMED' },
        { setType: 'WORKING', status: 'CONFIRMED' },
      ],
      4,
    );
    expect(summary.planValue).toBe('4/4');
    expect(summary.planCaption).toBe('По плану');
    expect(summary.warmupValue).toBe('1');
    expect(summary.extraValue).toBe('0');
    expect(summary.totalConfirmed).toBe(5);

    const withExtra = summarizeSetCounts(
      [
        { setType: 'WORKING', status: 'CONFIRMED' },
        { setType: 'WORKING', status: 'CONFIRMED' },
        { setType: 'WORKING', status: 'CONFIRMED' },
        { setType: 'WORKING', status: 'CONFIRMED' },
        { setType: 'WORKING', status: 'CONFIRMED' },
      ],
      4,
    );
    expect(withExtra.planValue).toBe('4/4');
    expect(withExtra.extraValue).toBe('1');
    expect(withExtra.totalLabel).toBe('Всего выполнено: 5 подходов');
  });
});
