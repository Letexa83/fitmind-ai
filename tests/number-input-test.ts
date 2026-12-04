import {
  formatHeightCm,
  parseHeightCmInput,
  sanitizeDecimalText,
} from '@/utils/number-input';

describe('ввод роста', () => {
  test('точка и запятая сохраняются в тексте', () => {
    expect(sanitizeDecimalText('180.5', 1)).toBe('180,5');
    expect(sanitizeDecimalText('180,5', 1)).toBe('180,5');
    expect(sanitizeDecimalText('180,', 1)).toBe('180,');
  });

  test('парсинг роста округляет до одного знака', () => {
    expect(parseHeightCmInput('180,5')).toBe(180.5);
    expect(parseHeightCmInput('180.44')).toBe(180.4);
    expect(formatHeightCm(180)).toBe('180');
    expect(formatHeightCm(180.5)).toBe('180,5');
  });
});
