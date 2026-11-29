import { describe, expect, it } from 'vitest';

import { cleanVacancyText, normalizeNbsp } from './vacancy-detail.js';

describe('normalizeNbsp', () => {
  it('replaces non-breaking spaces', () => {
    expect(normalizeNbsp('Вы\u00a0откликнулись')).toBe('Вы откликнулись');
  });
});

describe('cleanVacancyText', () => {
  it('trims lines and collapses whitespace', () => {
    expect(cleanVacancyText('  Разработка   на   Node.js  \n  Требования  ')).toBe(
      'Разработка на Node.js\nТребования',
    );
  });

  it('collapses repeated empty lines to one blank line', () => {
    expect(cleanVacancyText('Первый абзац\n\n\n\nВторой абзац')).toBe(
      'Первый абзац\n\nВторой абзац',
    );
  });

  it('normalizes windows line breaks and nbsp', () => {
    expect(cleanVacancyText('Строка 1\r\n\r\nСтрока\u00a02')).toBe('Строка 1\n\nСтрока 2');
  });
});
