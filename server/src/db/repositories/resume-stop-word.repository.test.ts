import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb } = await import('../client.js');
const { createResume } = await import('./resume.repository.js');
const {
  addResumeStopWord,
  listResumeStopWords,
  removeAllResumeStopWords,
  removeResumeStopWord,
  replaceResumeStopWords,
} = await import('./resume-stop-word.repository.js');

let resumeId = 0;

beforeAll(() => {
  migrate();
  resumeId = createResume({ name: 'StopWords', lastName: 'Иванов', firstName: 'Иван' }).id;
});

afterAll(() => {
  closeDb();
});

describe('resume stop word repository', () => {
  it('adds a stop word', () => {
    const created = addResumeStopWord(resumeId, { word: 'стажёр' });

    expect(created).toMatchObject({ resumeId, word: 'стажёр' });
    expect(listResumeStopWords(resumeId)).toHaveLength(1);
  });

  it('does not create duplicates for the same word', () => {
    const first = addResumeStopWord(resumeId, { word: '1С' });
    const second = addResumeStopWord(resumeId, { word: '1С' });

    expect(second.id).toBe(first.id);
    expect(listResumeStopWords(resumeId).filter((item) => item.word === '1С')).toHaveLength(1);
  });

  it('removes a single stop word', () => {
    const created = addResumeStopWord(resumeId, { word: 'удаляемое' });

    expect(removeResumeStopWord(resumeId, created.id)).toBe(true);
    expect(listResumeStopWords(resumeId).some((item) => item.id === created.id)).toBe(false);
    expect(removeResumeStopWord(resumeId, created.id)).toBe(false);
  });

  it('does not remove a stop word of another resume', () => {
    const otherResumeId = createResume({
      name: 'Other',
      lastName: 'Петров',
      firstName: 'Пётр',
    }).id;
    const created = addResumeStopWord(resumeId, { word: 'чужое' });

    expect(removeResumeStopWord(otherResumeId, created.id)).toBe(false);
    expect(listResumeStopWords(resumeId).some((item) => item.id === created.id)).toBe(true);

    removeResumeStopWord(resumeId, created.id);
  });

  it('removes all stop words of the resume', () => {
    expect(removeAllResumeStopWords(resumeId)).toBeGreaterThan(0);
    expect(listResumeStopWords(resumeId)).toHaveLength(0);
    expect(removeAllResumeStopWords(resumeId)).toBe(0);
  });

  it('replaces the whole list in a single transaction', () => {
    const replaced = replaceResumeStopWords(resumeId, [{ word: 'менеджер' }, { word: 'продажи' }]);

    expect(replaced.map((item) => item.word)).toEqual(['менеджер', 'продажи']);
    expect(listResumeStopWords(resumeId)).toHaveLength(2);
  });

  it('rolls back replacement when a duplicate word violates the unique index', () => {
    expect(() =>
      replaceResumeStopWords(resumeId, [
        { word: 'новое' },
        { word: 'продажи' },
        { word: 'продажи' },
      ]),
    ).toThrow();

    const items = listResumeStopWords(resumeId);

    expect(items).toHaveLength(2);
    expect(items[0]?.word).toBe('менеджер');
  });
});
