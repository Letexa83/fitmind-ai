import {
  equipmentPhotoRelativePath,
  exercisePhotoRelativePath,
  sanitizePhotoRelativePath,
} from '@/services/media/photo-paths';

describe('пути фотографий', () => {
  test('строит относительные пути упражнений и тренажёров', () => {
    expect(exercisePhotoRelativePath('ex-1', 'ph-1')).toBe('photos/exercises/ex-1/ph-1.jpg');
    expect(equipmentPhotoRelativePath('eq-1', 'ph-2')).toBe('photos/equipment/eq-1/ph-2.jpg');
  });

  test('принимает корректный относительный путь', () => {
    expect(sanitizePhotoRelativePath('photos/exercises/a/b.jpg')).toBe(
      'photos/exercises/a/b.jpg',
    );
  });

  test('блокирует выход за пределы photos/', () => {
    expect(() => sanitizePhotoRelativePath('../secret.jpg')).toThrow();
    expect(() => sanitizePhotoRelativePath('photos/../etc/passwd')).toThrow();
    expect(() => sanitizePhotoRelativePath('/absolute/path.jpg')).toThrow();
    expect(() => sanitizePhotoRelativePath('file:///tmp/x.jpg')).toThrow();
    expect(() => sanitizePhotoRelativePath('C:\\Windows\\x.jpg')).toThrow();
  });
});
