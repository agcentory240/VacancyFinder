import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb } = await import('../client.js');
const { createResume } = await import('./resume.repository.js');
const {
  addResumeCourse,
  listResumeCourses,
  removeAllResumeCourses,
  removeResumeCourse,
  replaceResumeCourses,
} = await import('./resume-course.repository.js');

let resumeId = 0;

beforeAll(() => {
  migrate();
  resumeId = createResume({ name: 'Courses', lastName: 'Иванов', firstName: 'Иван' }).id;
});

afterAll(() => {
  closeDb();
});

describe('resume course repository', () => {
  it('adds a course with all fields', () => {
    const created = addResumeCourse(resumeId, {
      name: 'Продвинутый TypeScript',
      organization: 'Otus',
      specialty: 'Frontend',
      graduationYear: 2024,
    });

    expect(created).toMatchObject({
      resumeId,
      name: 'Продвинутый TypeScript',
      organization: 'Otus',
      specialty: 'Frontend',
      graduationYear: 2024,
    });
    expect(listResumeCourses(resumeId)).toHaveLength(1);
  });

  it('fills optional fields with null when omitted', () => {
    const created = addResumeCourse(resumeId, { name: 'Курс без деталей' });

    expect(created.organization).toBeNull();
    expect(created.specialty).toBeNull();
    expect(created.graduationYear).toBeNull();
  });

  it('removes a single course', () => {
    const created = addResumeCourse(resumeId, { name: 'Удаляемый курс' });

    expect(removeResumeCourse(resumeId, created.id)).toBe(true);
    expect(listResumeCourses(resumeId).some((item) => item.id === created.id)).toBe(false);
    expect(removeResumeCourse(resumeId, created.id)).toBe(false);
  });

  it('does not remove a course of another resume', () => {
    const otherResumeId = createResume({
      name: 'Other',
      lastName: 'Петров',
      firstName: 'Пётр',
    }).id;
    const created = addResumeCourse(resumeId, { name: 'Чужой курс' });

    expect(removeResumeCourse(otherResumeId, created.id)).toBe(false);
    expect(listResumeCourses(resumeId).some((item) => item.id === created.id)).toBe(true);

    removeResumeCourse(resumeId, created.id);
  });

  it('removes all courses of the resume', () => {
    expect(removeAllResumeCourses(resumeId)).toBeGreaterThan(0);
    expect(listResumeCourses(resumeId)).toHaveLength(0);
    expect(removeAllResumeCourses(resumeId)).toBe(0);
  });

  it('replaces the whole list in a single transaction', () => {
    const replaced = replaceResumeCourses(resumeId, [
      { name: 'SQL', organization: 'Stepik', specialty: 'Базы данных', graduationYear: 2023 },
      { name: 'Английский', organization: 'Skyeng', specialty: 'Языки', graduationYear: null },
    ]);

    expect(replaced.map((item) => item.name)).toEqual(['SQL', 'Английский']);
    expect(listResumeCourses(resumeId)).toHaveLength(2);
  });

  it('rolls back replacement when a row violates the year constraint', () => {
    expect(() =>
      replaceResumeCourses(resumeId, [
        { name: 'Новый курс' },
        // Год вне CHECK-ограничения — транзакция должна откатиться.
        { name: 'Плохой курс', graduationYear: 1800 },
      ]),
    ).toThrow();

    const items = listResumeCourses(resumeId);

    expect(items).toHaveLength(2);
    expect(items[0]?.name).toBe('SQL');
  });
});
