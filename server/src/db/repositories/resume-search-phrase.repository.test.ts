import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb } = await import('../client.js');
const { createResume } = await import('./resume.repository.js');
const {
  addResumeSearchPhrase,
  listResumeSearchPhrases,
  removeAllResumeSearchPhrases,
  removeResumeSearchPhrase,
  replaceResumeSearchPhrases,
} = await import('./resume-search-phrase.repository.js');

let resumeId = 0;

beforeAll(() => {
  migrate();
  resumeId = createResume({ name: 'Phrases', lastName: 'Иванов', firstName: 'Иван' }).id;
});

afterAll(() => {
  closeDb();
});

describe('resume search phrase repository', () => {
  it('adds a phrase', () => {
    const created = addResumeSearchPhrase(resumeId, { phrase: 'backend разработчик' });

    expect(created).toMatchObject({ resumeId, phrase: 'backend разработчик' });
    expect(listResumeSearchPhrases(resumeId)).toHaveLength(1);
  });

  it('does not create duplicates for the same phrase', () => {
    const first = addResumeSearchPhrase(resumeId, { phrase: 'node.js' });
    const second = addResumeSearchPhrase(resumeId, { phrase: 'node.js' });

    expect(second.id).toBe(first.id);
    expect(listResumeSearchPhrases(resumeId).filter((item) => item.phrase === 'node.js')).toHaveLength(
      1,
    );
  });

  it('removes a single phrase', () => {
    const created = addResumeSearchPhrase(resumeId, { phrase: 'удаляемая фраза' });

    expect(removeResumeSearchPhrase(resumeId, created.id)).toBe(true);
    expect(listResumeSearchPhrases(resumeId).some((item) => item.id === created.id)).toBe(false);
    expect(removeResumeSearchPhrase(resumeId, created.id)).toBe(false);
  });

  it('does not remove a phrase of another resume', () => {
    const otherResumeId = createResume({
      name: 'Other',
      lastName: 'Петров',
      firstName: 'Пётр',
    }).id;
    const created = addResumeSearchPhrase(resumeId, { phrase: 'чужая фраза' });

    expect(removeResumeSearchPhrase(otherResumeId, created.id)).toBe(false);
    expect(listResumeSearchPhrases(resumeId).some((item) => item.id === created.id)).toBe(true);

    removeResumeSearchPhrase(resumeId, created.id);
  });

  it('removes all phrases of the resume', () => {
    expect(removeAllResumeSearchPhrases(resumeId)).toBeGreaterThan(0);
    expect(listResumeSearchPhrases(resumeId)).toHaveLength(0);
    expect(removeAllResumeSearchPhrases(resumeId)).toBe(0);
  });

  it('replaces the whole list in a single transaction', () => {
    const replaced = replaceResumeSearchPhrases(resumeId, [
      { phrase: 'typescript' },
      { phrase: 'frontend' },
    ]);

    expect(replaced.map((item) => item.phrase)).toEqual(['typescript', 'frontend']);
    expect(listResumeSearchPhrases(resumeId)).toHaveLength(2);
  });

  it('rolls back replacement when a duplicate phrase violates the unique index', () => {
    expect(() =>
      replaceResumeSearchPhrases(resumeId, [
        { phrase: 'новая' },
        { phrase: 'typescript' },
        { phrase: 'typescript' },
      ]),
    ).toThrow();

    const items = listResumeSearchPhrases(resumeId);

    expect(items).toHaveLength(2);
    expect(items[0]?.phrase).toBe('typescript');
  });
});
