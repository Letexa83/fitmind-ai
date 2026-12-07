import type { ComponentProps } from 'react';
import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import type { ExerciseCategory, LoadKind } from '@/domain/exercises/constants';

export type ExerciseIconGlyph = ComponentProps<typeof MaterialCommunityIcons>['name'];

export type ExerciseIconGroup =
  | 'equipment'
  | 'movement'
  | 'muscles'
  | 'cardio'
  | 'misc';

export type ExerciseIconDefinition = {
  key: string;
  label: string;
  group: ExerciseIconGroup;
  glyph: ExerciseIconGlyph;
  keywords: readonly string[];
  suggestedLoadKinds?: readonly LoadKind[];
};

export const EXERCISE_ICON_GROUP_LABEL: Record<ExerciseIconGroup, string> = {
  equipment: 'Оборудование',
  movement: 'Движения',
  muscles: 'Мышцы',
  cardio: 'Кардио',
  misc: 'Дополнительно',
};

export const DEFAULT_EXERCISE_ICON_KEY = 'misc_exercise';

/** Единый офлайн-реестр иконок упражнений (MaterialCommunityIcons). */
export const EXERCISE_ICON_REGISTRY: readonly ExerciseIconDefinition[] = [
  // Оборудование
  {
    key: 'eq_dumbbell',
    label: 'Гантели',
    group: 'equipment',
    glyph: 'dumbbell',
    keywords: ['гантели', 'гантель', 'dumbbell'],
    suggestedLoadKinds: ['strength'],
  },
  {
    key: 'eq_barbell',
    label: 'Штанга',
    group: 'equipment',
    glyph: 'weight',
    keywords: ['штанга', 'гриф', 'barbell'],
    suggestedLoadKinds: ['strength'],
  },
  {
    key: 'eq_kettlebell',
    label: 'Гири',
    group: 'equipment',
    glyph: 'kettlebell',
    keywords: ['гиря', 'гири', 'kettlebell'],
    suggestedLoadKinds: ['strength'],
  },
  {
    key: 'eq_bench',
    label: 'Силовая скамья',
    group: 'equipment',
    glyph: 'bench-back',
    keywords: ['скамья', 'лавка', 'bench'],
    suggestedLoadKinds: ['strength'],
  },
  {
    key: 'eq_cable',
    label: 'Грузовой блок',
    group: 'equipment',
    glyph: 'transit-connection-variant',
    keywords: ['блок', 'кабель', 'кроссовер', 'cable'],
    suggestedLoadKinds: ['strength'],
  },
  {
    key: 'eq_machine',
    label: 'Тренажёр',
    group: 'equipment',
    glyph: 'weight-lifter',
    keywords: ['тренажёр', 'машина', 'machine'],
    suggestedLoadKinds: ['strength'],
  },
  {
    key: 'eq_pullup',
    label: 'Турник',
    group: 'equipment',
    glyph: 'human-handsup',
    keywords: ['турник', 'подтягивания', 'pull-up'],
    suggestedLoadKinds: ['strength'],
  },
  {
    key: 'eq_dip',
    label: 'Брусья',
    group: 'equipment',
    glyph: 'minus-box-outline',
    keywords: ['брусья', 'отжимания на брусьях', 'dips'],
    suggestedLoadKinds: ['strength'],
  },
  {
    key: 'eq_band',
    label: 'Эспандер',
    group: 'equipment',
    glyph: 'vector-polyline',
    keywords: ['эспандер', 'резина', 'лента', 'band'],
    suggestedLoadKinds: ['strength'],
  },
  {
    key: 'eq_bodyweight',
    label: 'Собственный вес',
    group: 'equipment',
    glyph: 'human',
    keywords: ['свой вес', 'bodyweight', 'без оборудования'],
    suggestedLoadKinds: ['strength'],
  },

  // Движения
  {
    key: 'mov_press',
    label: 'Жим',
    group: 'movement',
    glyph: 'arrow-up-bold',
    keywords: ['жим', 'press', 'выжимание'],
    suggestedLoadKinds: ['strength'],
  },
  {
    key: 'mov_pull',
    label: 'Тяга',
    group: 'movement',
    glyph: 'arrow-down-bold',
    keywords: ['тяга', 'row', 'pull'],
    suggestedLoadKinds: ['strength'],
  },
  {
    key: 'mov_curl',
    label: 'Сгибание',
    group: 'movement',
    glyph: 'arrow-collapse-horizontal',
    keywords: ['сгибание', 'curl'],
    suggestedLoadKinds: ['strength'],
  },
  {
    key: 'mov_extend',
    label: 'Разгибание',
    group: 'movement',
    glyph: 'arrow-expand-horizontal',
    keywords: ['разгибание', 'extension'],
    suggestedLoadKinds: ['strength'],
  },
  {
    key: 'mov_raise',
    label: 'Разведение',
    group: 'movement',
    glyph: 'arrow-expand',
    keywords: ['разведение', 'махи', 'raise', 'fly'],
    suggestedLoadKinds: ['strength'],
  },

  // Мышцы
  {
    key: 'mus_chest',
    label: 'Грудь',
    group: 'muscles',
    glyph: 'human-male',
    keywords: ['грудь', 'пекторальные', 'chest'],
  },
  {
    key: 'mus_back',
    label: 'Спина',
    group: 'muscles',
    glyph: 'human-handsdown',
    keywords: ['спина', 'широчайшие', 'back'],
  },
  {
    key: 'mus_shoulders',
    label: 'Плечи',
    group: 'muscles',
    glyph: 'account-arrow-up',
    keywords: ['плечи', 'дельты', 'shoulders'],
  },
  {
    key: 'mus_biceps',
    label: 'Бицепс',
    group: 'muscles',
    glyph: 'arm-flex',
    keywords: ['бицепс', 'biceps'],
  },
  {
    key: 'mus_triceps',
    label: 'Трицепс',
    group: 'muscles',
    glyph: 'arm-flex-outline',
    keywords: ['трицепс', 'triceps'],
  },
  {
    key: 'mus_forearms',
    label: 'Предплечья',
    group: 'muscles',
    glyph: 'hand-back-left',
    keywords: ['предплечья', 'кисти', 'forearms'],
  },
  {
    key: 'mus_abs',
    label: 'Пресс',
    group: 'muscles',
    glyph: 'circle-slice-8',
    keywords: ['пресс', 'кор', 'abs', 'core'],
  },
  {
    key: 'mus_legs',
    label: 'Ноги',
    group: 'muscles',
    glyph: 'human-walker',
    keywords: ['ноги', 'квадрицепс', 'бедро', 'legs'],
  },
  {
    key: 'mus_glutes',
    label: 'Ягодицы',
    group: 'muscles',
    glyph: 'seat',
    keywords: ['ягодицы', 'glutes'],
  },
  {
    key: 'mus_fullbody',
    label: 'Всё тело',
    group: 'muscles',
    glyph: 'human-male-female',
    keywords: ['всё тело', 'full body', 'комплекс'],
  },

  // Кардио
  {
    key: 'cardio_swim',
    label: 'Плавание',
    group: 'cardio',
    glyph: 'swim',
    keywords: ['плавание', 'бассейн', 'swim'],
    suggestedLoadKinds: ['swimming'],
  },
  {
    key: 'cardio_bike',
    label: 'Велотренажёр',
    group: 'cardio',
    glyph: 'bike',
    keywords: ['велосипед', 'велотренажёр', 'bike'],
    suggestedLoadKinds: ['bike'],
  },
  {
    key: 'cardio_treadmill',
    label: 'Беговая дорожка',
    group: 'cardio',
    glyph: 'shoe-print',
    keywords: ['дорожка', 'treadmill'],
    suggestedLoadKinds: ['treadmill'],
  },
  {
    key: 'cardio_walk',
    label: 'Ходьба',
    group: 'cardio',
    glyph: 'walk',
    keywords: ['ходьба', 'walk'],
    suggestedLoadKinds: ['treadmill'],
  },
  {
    key: 'cardio_run',
    label: 'Бег',
    group: 'cardio',
    glyph: 'run',
    keywords: ['бег', 'run'],
    suggestedLoadKinds: ['treadmill'],
  },
  {
    key: 'cardio_elliptical',
    label: 'Эллиптический тренажёр',
    group: 'cardio',
    glyph: 'orbit',
    keywords: ['эллипс', 'elliptical'],
  },
  {
    key: 'cardio_rower',
    label: 'Гребной тренажёр',
    group: 'cardio',
    glyph: 'rowing',
    keywords: ['гребля', 'rower', 'rowing'],
  },
  {
    key: 'cardio_stepper',
    label: 'Степпер',
    group: 'cardio',
    glyph: 'stairs',
    keywords: ['степпер', 'лестница', 'stepper'],
  },
  {
    key: 'cardio_jump_rope',
    label: 'Скакалка',
    group: 'cardio',
    glyph: 'jump-rope',
    keywords: ['скакалка', 'прыжки', 'rope'],
  },
  {
    key: 'cardio_generic',
    label: 'Универсальное кардио',
    group: 'cardio',
    glyph: 'heart-pulse',
    keywords: ['кардио', 'выносливость', 'cardio'],
  },

  // Дополнительно
  {
    key: 'misc_warmup',
    label: 'Разминка',
    group: 'misc',
    glyph: 'fire',
    keywords: ['разминка', 'warmup'],
  },
  {
    key: 'misc_cooldown',
    label: 'Заминка',
    group: 'misc',
    glyph: 'snowflake',
    keywords: ['заминка', 'cooldown'],
  },
  {
    key: 'misc_stretch',
    label: 'Растяжка',
    group: 'misc',
    glyph: 'yoga',
    keywords: ['растяжка', 'stretch'],
  },
  {
    key: 'misc_mobility',
    label: 'Мобильность',
    group: 'misc',
    glyph: 'axis-arrow',
    keywords: ['мобильность', 'mobility'],
  },
  {
    key: 'misc_recovery',
    label: 'Восстановление',
    group: 'misc',
    glyph: 'restore',
    keywords: ['восстановление', 'recovery'],
  },
  {
    key: 'misc_circuit',
    label: 'Круговая тренировка',
    group: 'misc',
    glyph: 'reload',
    keywords: ['круговая', 'circuit'],
  },
  {
    key: 'misc_functional',
    label: 'Функциональная тренировка',
    group: 'misc',
    glyph: 'karate',
    keywords: ['функционал', 'functional'],
  },
  {
    key: DEFAULT_EXERCISE_ICON_KEY,
    label: 'Универсальное упражнение',
    group: 'misc',
    glyph: 'dumbbell',
    keywords: ['универсальное', 'упражнение', 'default'],
  },
] as const;

const REGISTRY_BY_KEY = new Map(
  EXERCISE_ICON_REGISTRY.map((item) => [item.key, item] as const),
);

export function getExerciseIconDefinition(key: string | null | undefined): ExerciseIconDefinition {
  if (key && REGISTRY_BY_KEY.has(key)) {
    return REGISTRY_BY_KEY.get(key)!;
  }
  return REGISTRY_BY_KEY.get(DEFAULT_EXERCISE_ICON_KEY)!;
}

export function isKnownExerciseIconKey(key: string | null | undefined): boolean {
  return typeof key === 'string' && REGISTRY_BY_KEY.has(key);
}

export function listExerciseIconKeys(): string[] {
  return EXERCISE_ICON_REGISTRY.map((item) => item.key);
}

export function suggestedExerciseIconKey(
  category: ExerciseCategory,
  loadKind: LoadKind,
): string {
  if (loadKind === 'swimming' || category === 'swimming') {
    return 'cardio_swim';
  }
  if (loadKind === 'bike' || category === 'bike') {
    return 'cardio_bike';
  }
  if (loadKind === 'treadmill' || category === 'treadmill') {
    return 'cardio_treadmill';
  }
  if (category === 'other_cardio') {
    return 'cardio_generic';
  }
  if (category === 'dumbbells') {
    return 'eq_dumbbell';
  }
  if (category === 'barbell') {
    return 'eq_barbell';
  }
  if (category === 'machines') {
    return 'eq_machine';
  }
  if (category === 'cables') {
    return 'eq_cable';
  }
  if (category === 'bodyweight') {
    return 'eq_bodyweight';
  }
  return DEFAULT_EXERCISE_ICON_KEY;
}

export function searchExerciseIcons(query: string): ExerciseIconDefinition[] {
  const needle = query.trim().toLocaleLowerCase('ru-RU');
  if (!needle) {
    return [...EXERCISE_ICON_REGISTRY];
  }
  return EXERCISE_ICON_REGISTRY.filter((item) => {
    if (item.label.toLocaleLowerCase('ru-RU').includes(needle)) {
      return true;
    }
    if (item.key.toLocaleLowerCase('en-US').includes(needle)) {
      return true;
    }
    return item.keywords.some((keyword) => keyword.toLocaleLowerCase('ru-RU').includes(needle));
  });
}

export function assertUniqueExerciseIconKeys(): void {
  const keys = EXERCISE_ICON_REGISTRY.map((item) => item.key);
  if (new Set(keys).size !== keys.length) {
    throw new Error('Ключи реестра иконок должны быть уникальными.');
  }
  if (!REGISTRY_BY_KEY.has(DEFAULT_EXERCISE_ICON_KEY)) {
    throw new Error('В реестре отсутствует резервная иконка.');
  }
}
