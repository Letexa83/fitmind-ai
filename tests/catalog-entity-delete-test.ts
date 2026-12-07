import {
  assessEquipmentDeletion,
  assessExerciseDeletion,
  deleteUnusedEquipment,
  deleteUnusedExercise,
} from '@/features/catalog/catalog-entity-delete';

describe('удаление сущностей справочника', () => {
  test('экспортирует assess/delete для упражнений и тренажёров', () => {
    expect(typeof assessExerciseDeletion).toBe('function');
    expect(typeof assessEquipmentDeletion).toBe('function');
    expect(typeof deleteUnusedExercise).toBe('function');
    expect(typeof deleteUnusedEquipment).toBe('function');
  });
});
