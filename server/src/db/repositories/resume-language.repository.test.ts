import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb } = await import('../client.js');
const { createResume } = await import('./resume.repository.js');
const {
  addResumeLanguage,
  listResumeLanguages,
  removeAllResumeLanguages,
  removeResumeLanguage,
  replaceResumeLanguages,
} = await import('./resume-language.repository.js');

let resumeId = 0;

beforeAll(() => {
  migrate();
  resumeId = createResume({ name: 'Lang', lastName: 'Иванов', firstName: 'Иван' }).id;
});

afterAll(() => {
  closeDb();
});

describe('resume language repository', () => {
  it('adds a language and returns the saved row', () => {
    const created = addResumeLanguage(resumeId, { language: 'Английский', level: 'B2' });

    expect(created).toMatchObject({
      resumeId,
      language: 'Английский',
      level: 'B2',
    });
    expect(listResumeLanguages(resumeId)).toHaveLength(1);
  });

  it('updates the level on repeated add of the same language', () => {
    const updated = addResumeLanguage(resumeId, { language: 'Английский', level: 'C1' });
    const items = listResumeLanguages(resumeId).filter(
      (item) => item.language === 'Английский',
    );

    expect(items).toHaveLength(1);
    expect(updated.level).toBe('C1');
  });

  it('removes a single language', () => {
    const created = addResumeLanguage(resumeId, { language: 'Немецкий', level: 'A2' });

    expect(removeResumeLanguage(resumeId, created.id)).toBe(true);
    expect(listResumeLanguages(resumeId).some((item) => item.id === created.id)).toBe(false);
    expect(removeResumeLanguage(resumeId, created.id)).toBe(false);
  });

  it('does not remove a language of another resume', () => {
    const otherResumeId = createResume({
      name: 'Other',
      lastName: 'Петров',
      firstName: 'Пётр',
    }).id;
    const created = addResumeLanguage(resumeId, { language: 'Французский', level: 'A1' });

    expect(removeResumeLanguage(otherResumeId, created.id)).toBe(false);
    expect(listResumeLanguages(resumeId).some((item) => item.id === created.id)).toBe(true);

    removeResumeLanguage(resumeId, created.id);
  });

  it('removes all languages of the resume', () => {
    addResumeLanguage(resumeId, { language: 'Испанский', level: 'B1' });
    addResumeLanguage(resumeId, { language: 'Итальянский', level: 'A2' });

    expect(removeAllResumeLanguages(resumeId)).toBeGreaterThan(0);
    expect(listResumeLanguages(resumeId)).toHaveLength(0);
    expect(removeAllResumeLanguages(resumeId)).toBe(0);
  });

  it('replaces the whole list in a single transaction', () => {
    const replaced = replaceResumeLanguages(resumeId, [
      { language: 'Английский', level: 'C1' },
      { language: 'Китайский', level: 'A1' },
    ]);

    expect(replaced.map((item) => item.language)).toEqual(['Английский', 'Китайский']);
    expect(replaced.map((item) => item.level)).toEqual(['C1', 'A1']);
    expect(listResumeLanguages(resumeId)).toHaveLength(2);
  });

  it('accepts the native language level', () => {
    const created = addResumeLanguage(resumeId, { language: 'Русский', level: 'NATIVE' });

    expect(created.level).toBe('NATIVE');
    expect(listResumeLanguages(resumeId).some((item) => item.id === created.id)).toBe(true);

    removeResumeLanguage(resumeId, created.id);
  });

  it('rolls back replacement when a duplicate language is passed', () => {
    replaceResumeLanguages(resumeId, [{ language: 'Английский', level: 'B2' }]);

    expect(() =>
      replaceResumeLanguages(resumeId, [
        { language: 'Английский', level: 'C1' },
        { language: 'Английский', level: 'A1' },
      ]),
    ).toThrow();

    const items = listResumeLanguages(resumeId);
    expect(items).toHaveLength(1);
    expect(items[0]?.level).toBe('B2');
  });
});
