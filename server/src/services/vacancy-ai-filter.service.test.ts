import { describe, expect, it } from 'vitest';

import { parseVacancyFilterPayload } from './vacancy-ai-filter.service.js';

describe('parseVacancyFilterPayload', () => {
  it('returns normalized verdicts', () => {
    const verdicts = parseVacancyFilterPayload({
      results: [
        { id: '139702894', rejected: true, reason: '  Требуется   Golang  ' },
        { id: 123, rejected: false, reason: 'Соответствует профилю' },
      ],
    });

    expect(verdicts).toEqual([
      { id: '139702894', rejected: true, reason: 'Требуется Golang' },
      { id: '123', rejected: false, reason: 'Соответствует профилю' },
    ]);
  });

  it('fills default reason when model omits it', () => {
    const verdicts = parseVacancyFilterPayload({
      results: [
        { id: '1', rejected: true },
        { id: '2', rejected: false, reason: '' },
      ],
    });

    expect(verdicts).toEqual([
      { id: '1', rejected: true, reason: 'Не соответствует профилю резюме' },
      { id: '2', rejected: false, reason: 'Соответствует профилю' },
    ]);
  });

  it('skips invalid entries and deduplicates ids', () => {
    const verdicts = parseVacancyFilterPayload({
      results: [
        { id: '1', rejected: true, reason: 'Первая причина' },
        { id: '1', rejected: false, reason: 'Дубль' },
        { id: '', rejected: true, reason: 'Пустой id' },
        { id: '2', rejected: 'yes', reason: 'Не boolean' },
        { notAnId: true },
        { id: '3', rejected: false, reason: 'Подходит' },
      ],
    });

    expect(verdicts).toEqual([
      { id: '1', rejected: true, reason: 'Первая причина' },
      { id: '3', rejected: false, reason: 'Подходит' },
    ]);
  });

  it('truncates too long reason', () => {
    const verdicts = parseVacancyFilterPayload({
      results: [{ id: '1', rejected: true, reason: 'а'.repeat(500) }],
    });

    expect(verdicts[0]?.reason.length).toBe(200);
    expect(verdicts[0]?.reason.endsWith('…')).toBe(true);
  });

  it('throws when there is no results array', () => {
    expect(() => parseVacancyFilterPayload({ verdicts: [] })).toThrow();
    expect(() => parseVacancyFilterPayload(null)).toThrow();
  });

  it('throws when no valid verdicts', () => {
    expect(() => parseVacancyFilterPayload({ results: [{ id: '', rejected: true }] })).toThrow();
  });
});
