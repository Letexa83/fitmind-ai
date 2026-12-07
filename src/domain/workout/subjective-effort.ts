export const SUBJECTIVE_EFFORT_VALUES = ['EASY', 'COMFORTABLE', 'HARD', 'LIMIT'] as const;
export type SubjectiveEffort = (typeof SUBJECTIVE_EFFORT_VALUES)[number];

export const SUBJECTIVE_EFFORT_LABEL: Record<SubjectiveEffort, string> = {
  EASY: 'Легко',
  COMFORTABLE: 'Комфортно',
  HARD: 'Тяжело',
  LIMIT: 'На пределе',
};
