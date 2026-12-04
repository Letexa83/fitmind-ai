import {
  commentFromDb,
  commentToDb,
  normalizeOptionalComment,
} from '@/features/profile/normalize-comments';

describe('комментарии профиля', () => {
  test('пустая строка становится null', () => {
    expect(normalizeOptionalComment('')).toBeNull();
    expect(normalizeOptionalComment('   ')).toBeNull();
    expect(normalizeOptionalComment(null)).toBeNull();
  });

  test('непустой текст обрезается по краям', () => {
    expect(normalizeOptionalComment('  боль в колене  ')).toBe('боль в колене');
  });

  test('в БД null пишется как пустая строка и обратно читается как null', () => {
    expect(commentToDb(null)).toBe('');
    expect(commentFromDb('')).toBeNull();
    expect(commentFromDb('текст')).toBe('текст');
  });
});
