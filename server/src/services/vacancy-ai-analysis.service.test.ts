import { describe, expect, it } from 'vitest';

import { parseVacancyAnalysisPayload } from './vacancy-ai-analysis.service.js';

describe('parseVacancyAnalysisPayload', () => {
  it('normalizes score and analysis', () => {
    const results = parseVacancyAnalysisPayload({
      results: [
        { id: '1', score: 67.6, analysis: '  Подходит.\n\nНе хватает Docker.  ' },
        { id: 2, score: 150, analysis: 'Отлично' },
        { id: '3', score: -10, analysis: 'Нет' },
      ],
    });

    expect(results).toEqual([
      { id: '1', score: 68, analysis: 'Подходит.\n\nНе хватает Docker.' },
      { id: '2', score: 100, analysis: 'Отлично' },
      { id: '3', score: 0, analysis: 'Нет' },
    ]);
  });

  it('skips invalid entries and deduplicates ids', () => {
    const results = parseVacancyAnalysisPayload({
      results: [
        { id: '1', score: 50, analysis: 'Первый' },
        { id: '1', score: 10, analysis: 'Дубль' },
        { id: '', score: 10, analysis: 'Пустой id' },
        { id: '2', score: 'нет', analysis: 'Не число' },
        { id: '3', score: 30, analysis: '   ' },
        { id: '4', score: 40, analysis: 'Подходит' },
      ],
    });

    expect(results).toEqual([
      { id: '1', score: 50, analysis: 'Первый' },
      { id: '4', score: 40, analysis: 'Подходит' },
    ]);
  });

  it('throws when there is no results array', () => {
    expect(() => parseVacancyAnalysisPayload({ verdicts: [] })).toThrow();
    expect(() => parseVacancyAnalysisPayload(null)).toThrow();
  });

  it('throws when no valid results', () => {
    expect(() =>
      parseVacancyAnalysisPayload({ results: [{ id: '', score: 10, analysis: 'Нет' }] }),
    ).toThrow();
  });
});
