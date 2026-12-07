import catalogJson from '@/database/seeds/catalog/fitmind_catalog_v1.json';
import {
  inferExerciseCategory,
  mapIconHint,
  mapLoadKind,
  mapMuscleLabel,
  mapPrimaryAndSecondaryMuscles,
} from '@/database/seeds/catalog/catalog-mapping';
import { validatePortableCatalog } from '@/database/seeds/catalog/catalog-schema';
import { isKnownExerciseIconKey } from '@/domain/icons/exercise-icon-registry';
import { prepareCatalogImport } from '@/features/catalog/import-portable-catalog';

describe('каталог fitmind_catalog_v1', () => {
  test('JSON валиден и ключи уникальны', () => {
    const { catalog, issues } = validatePortableCatalog(catalogJson);
    expect(catalog).not.toBeNull();
    expect(catalog?.exercises).toHaveLength(128);
    expect(catalog?.equipment).toHaveLength(53);
    expect(catalog?.places).toHaveLength(5);
    expect(issues.filter((item) => item.message.includes('Дублирующий'))).toHaveLength(0);
  });

  test('prepareCatalogImport совпадает с прямой валидацией', () => {
    const direct = validatePortableCatalog(catalogJson);
    const viaFeature = prepareCatalogImport(catalogJson);
    expect(viaFeature.catalog?.catalog_version).toBe(direct.catalog?.catalog_version);
  });

  test('все load_kind поддерживаются', () => {
    for (const exercise of catalogJson.exercises) {
      expect(mapLoadKind(exercise.load_kind)).not.toBeNull();
    }
  });

  test('иконки маппятся на известные ключи реестра', () => {
    for (const exercise of catalogJson.exercises) {
      const loadKind = mapLoadKind(exercise.load_kind)!;
      const category = inferExerciseCategory({
        loadKind,
        requiredKeys: exercise.equipment_required_keys,
        optionalKeys: exercise.equipment_optional_keys,
      });
      const icon = mapIconHint(exercise.icon_hint, category, loadKind);
      expect(isKnownExerciseIconKey(icon)).toBe(true);
    }
  });

  test('ссылки оборудования целостны', () => {
    const keys = new Set(catalogJson.equipment.map((item) => item.key));
    for (const exercise of catalogJson.exercises) {
      for (const key of [
        ...exercise.equipment_required_keys,
        ...exercise.equipment_optional_keys,
        ...exercise.equipment_alternative_keys,
      ]) {
        expect(keys.has(key)).toBe(true);
      }
    }
  });

  test('мышечные группы сопоставляются без потери primary', () => {
    expect(mapMuscleLabel('грудные')).toBe('chest');
    expect(mapMuscleLabel('широчайшие')).toBe('back');
    const mapped = mapPrimaryAndSecondaryMuscles({
      primary: ['грудные', 'трицепс'],
      secondary: ['передние дельты'],
      loadKind: 'strength',
    });
    expect(mapped.primary).toBe('chest');
    expect(mapped.secondary).toEqual(['triceps', 'shoulders']);
  });

  test('категория выводится из оборудования, а не из category_hint мышцы', () => {
    expect(
      inferExerciseCategory({
        loadKind: 'strength',
        requiredKeys: ['dumbbells', 'flat_bench'],
        optionalKeys: [],
      }),
    ).toBe('dumbbells');
    expect(
      inferExerciseCategory({
        loadKind: 'swimming',
        requiredKeys: [],
        optionalKeys: [],
      }),
    ).toBe('swimming');
  });
});
