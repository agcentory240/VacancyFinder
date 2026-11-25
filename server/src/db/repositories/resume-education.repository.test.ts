import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb } = await import('../client.js');
const { createResume } = await import('./resume.repository.js');
const {
  addResumeEducation,
  listResumeEducations,
  removeAllResumeEducations,
  removeResumeEducation,
  replaceResumeEducations,
} = await import('./resume-education.repository.js');

let resumeId = 0;

beforeAll(() => {
  migrate();
  resumeId = createResume({ name: 'Education', lastName: 'Иванов', firstName: 'Иван' }).id;
});

afterAll(() => {
  closeDb();
});

describe('resume education repository', () => {
  it('adds an education row with all fields', () => {
    const created = addResumeEducation(resumeId, {
      name: 'МГУ',
      specialty: 'Прикладная математика',
      level: 'HIGHER',
      graduationYear: 2018,
    });

    expect(created).toMatchObject({
      resumeId,
      name: 'МГУ',
      specialty: 'Прикладная математика',
      level: 'HIGHER',
      graduationYear: 2018,
    });
    expect(listResumeEducations(resumeId)).toHaveLength(1);
  });

  it('keeps graduation year null when omitted', () => {
    const created = addResumeEducation(resumeId, {
      name: 'Курсы',
      specialty: 'Тестирование',
      level: 'SECONDARY_SPECIAL',
    });

    expect(created.graduationYear).toBeNull();
  });

  it('removes a single education row', () => {
    const created = addResumeEducation(resumeId, {
      name: 'Вуз',
      specialty: 'Экономика',
      level: 'BACHELOR',
    });

    expect(removeResumeEducation(resumeId, created.id)).toBe(true);
    expect(listResumeEducations(resumeId).some((item) => item.id === created.id)).toBe(false);
    expect(removeResumeEducation(resumeId, created.id)).toBe(false);
  });

  it('does not remove education of another resume', () => {
    const otherResumeId = createResume({
      name: 'Other',
      lastName: 'Петров',
      firstName: 'Пётр',
    }).id;
    const created = addResumeEducation(resumeId, {
      name: 'МФТИ',
      specialty: 'Физика',
      level: 'MASTER',
    });

    expect(removeResumeEducation(otherResumeId, created.id)).toBe(false);
    expect(listResumeEducations(resumeId).some((item) => item.id === created.id)).toBe(true);

    removeResumeEducation(resumeId, created.id);
  });

  it('removes all education rows of the resume', () => {
    expect(removeAllResumeEducations(resumeId)).toBeGreaterThan(0);
    expect(listResumeEducations(resumeId)).toHaveLength(0);
    expect(removeAllResumeEducations(resumeId)).toBe(0);
  });

  it('replaces the whole list in a single transaction', () => {
    const replaced = replaceResumeEducations(resumeId, [
      {
        name: 'МГУ',
        specialty: 'Прикладная математика',
        level: 'HIGHER',
        graduationYear: 2018,
      },
      { name: 'Онлайн-курсы', specialty: 'Frontend', level: 'SECONDARY', graduationYear: null },
    ]);

    expect(replaced.map((item) => item.name)).toEqual(['МГУ', 'Онлайн-курсы']);
    expect(replaced.map((item) => item.level)).toEqual(['HIGHER', 'SECONDARY']);
    expect(listResumeEducations(resumeId)).toHaveLength(2);
  });

  it('rolls back replacement when a row violates the level constraint', () => {
    expect(() =>
      replaceResumeEducations(resumeId, [
        {
          name: 'Вуз',
          specialty: 'Информатика',
          level: 'HIGHER',
        },
        {
          name: 'Вуз',
          specialty: 'Информатика',
          // Значение вне CHECK-ограничения — транзакция должна откатиться.
          level: 'UNKNOWN' as never,
        },
      ]),
    ).toThrow();

    const items = listResumeEducations(resumeId);
    expect(items).toHaveLength(2);
    expect(items[0]?.name).toBe('МГУ');
  });
});
