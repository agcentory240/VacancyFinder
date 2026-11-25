import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb } = await import('../client.js');
const { createResume } = await import('./resume.repository.js');
const {
  addResumeExperience,
  listResumeExperiences,
  removeAllResumeExperiences,
  removeResumeExperience,
  replaceResumeExperiences,
} = await import('./resume-experience.repository.js');

let resumeId = 0;

beforeAll(() => {
  migrate();
  resumeId = createResume({ name: 'Experience', lastName: 'Иванов', firstName: 'Иван' }).id;
});

afterAll(() => {
  closeDb();
});

describe('resume experience repository', () => {
  it('adds an experience with all fields', () => {
    const created = addResumeExperience(resumeId, {
      position: 1,
      company: 'ООО Ромашка',
      title: 'Full-stack разработчик',
      startMonth: 3,
      startYear: 2020,
      endMonth: 11,
      endYear: 2023,
      responsibilities: 'Разработка панели и API',
      achievements: 'Сократил время сборки в 2 раза',
      aiDescription: 'Работал над системой поиска вакансий',
      stack: 'React, Node.js, SQLite',
    });

    expect(created).toMatchObject({
      resumeId,
      position: 1,
      company: 'ООО Ромашка',
      title: 'Full-stack разработчик',
      startMonth: 3,
      startYear: 2020,
      endMonth: 11,
      endYear: 2023,
      responsibilities: 'Разработка панели и API',
      achievements: 'Сократил время сборки в 2 раза',
      aiDescription: 'Работал над системой поиска вакансий',
      stack: 'React, Node.js, SQLite',
    });
    expect(listResumeExperiences(resumeId)).toHaveLength(1);
  });

  it('fills optional fields with null when omitted', () => {
    const created = addResumeExperience(resumeId, {
      position: 2,
      company: 'ИП Петров',
      title: 'Верстальщик',
      startMonth: 1,
      startYear: 2018,
      responsibilities: 'Вёрстка лендингов',
    });

    expect(created.endMonth).toBeNull();
    expect(created.endYear).toBeNull();
    expect(created.achievements).toBeNull();
    expect(created.aiDescription).toBeNull();
    expect(created.stack).toBeNull();
  });

  it('sorts the list by position regardless of insertion order', () => {
    const items = replaceResumeExperiences(resumeId, [
      {
        position: 3,
        company: 'C',
        title: 'Третья',
        startMonth: 1,
        startYear: 2022,
        responsibilities: 'Обязанности C',
      },
      {
        position: 1,
        company: 'A',
        title: 'Первая',
        startMonth: 1,
        startYear: 2020,
        responsibilities: 'Обязанности A',
      },
      {
        position: 2,
        company: 'B',
        title: 'Вторая',
        startMonth: 1,
        startYear: 2021,
        responsibilities: 'Обязанности B',
      },
    ]);

    expect(items.map((item) => item.company)).toEqual(['A', 'B', 'C']);
  });

  it('removes a single experience', () => {
    const created = addResumeExperience(resumeId, {
      position: 4,
      company: 'Удаляемая',
      title: 'Должность',
      startMonth: 1,
      startYear: 2020,
      responsibilities: 'Обязанности',
    });

    expect(removeResumeExperience(resumeId, created.id)).toBe(true);
    expect(listResumeExperiences(resumeId).some((item) => item.id === created.id)).toBe(false);
    expect(removeResumeExperience(resumeId, created.id)).toBe(false);
  });

  it('does not remove an experience of another resume', () => {
    const otherResumeId = createResume({
      name: 'Other',
      lastName: 'Петров',
      firstName: 'Пётр',
    }).id;
    const created = addResumeExperience(resumeId, {
      position: 5,
      company: 'Чужая',
      title: 'Должность',
      startMonth: 1,
      startYear: 2020,
      responsibilities: 'Обязанности',
    });

    expect(removeResumeExperience(otherResumeId, created.id)).toBe(false);
    expect(listResumeExperiences(resumeId).some((item) => item.id === created.id)).toBe(true);

    removeResumeExperience(resumeId, created.id);
  });

  it('removes all experiences of the resume', () => {
    expect(removeAllResumeExperiences(resumeId)).toBeGreaterThan(0);
    expect(listResumeExperiences(resumeId)).toHaveLength(0);
    expect(removeAllResumeExperiences(resumeId)).toBe(0);
  });

  it('rolls back replacement when a row violates a constraint', () => {
    replaceResumeExperiences(resumeId, [
      {
        position: 1,
        company: 'Первая',
        title: 'Должность',
        startMonth: 1,
        startYear: 2020,
        responsibilities: 'Обязанности',
      },
    ]);

    expect(() =>
      replaceResumeExperiences(resumeId, [
        {
          position: 2,
          company: 'Новая',
          title: 'Должность',
          startMonth: 1,
          startYear: 2021,
          responsibilities: 'Обязанности',
        },
        {
          position: 3,
          company: 'Плохая',
          title: 'Должность',
          // Месяц вне диапазона 1..12 — CHECK должен отклонить вставку.
          startMonth: 13,
          startYear: 2021,
          responsibilities: 'Обязанности',
        },
      ]),
    ).toThrow();

    const items = listResumeExperiences(resumeId);

    expect(items).toHaveLength(1);
    expect(items[0]?.company).toBe('Первая');
  });
});
