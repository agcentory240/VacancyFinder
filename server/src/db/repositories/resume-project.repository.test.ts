import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb } = await import('../client.js');
const { createResume } = await import('./resume.repository.js');
const {
  addResumeProject,
  listResumeProjects,
  removeAllResumeProjects,
  removeResumeProject,
  replaceResumeProjects,
} = await import('./resume-project.repository.js');

let resumeId = 0;

beforeAll(() => {
  migrate();
  resumeId = createResume({ name: 'Projects', lastName: 'Иванов', firstName: 'Иван' }).id;
});

afterAll(() => {
  closeDb();
});

describe('resume project repository', () => {
  it('adds a project with all fields', () => {
    const created = addResumeProject(resumeId, {
      name: 'VacancyFinder',
      url: 'https://github.com/user/vacancyfinder',
      description: 'Локальная система поиска вакансий',
      stack: 'React, Node.js, SQLite',
      role: 'Full-stack разработчик',
      aiDescription: '# README\nПроект для поиска вакансий.',
    });

    expect(created).toMatchObject({
      resumeId,
      name: 'VacancyFinder',
      url: 'https://github.com/user/vacancyfinder',
      description: 'Локальная система поиска вакансий',
      stack: 'React, Node.js, SQLite',
      role: 'Full-stack разработчик',
      aiDescription: '# README\nПроект для поиска вакансий.',
    });
    expect(listResumeProjects(resumeId)).toHaveLength(1);
  });

  it('fills optional fields with null when omitted', () => {
    const created = addResumeProject(resumeId, {
      name: 'Пет-проект',
      description: 'Учебный проект',
    });

    expect(created.url).toBeNull();
    expect(created.stack).toBeNull();
    expect(created.role).toBeNull();
    expect(created.aiDescription).toBeNull();
  });

  it('removes a single project', () => {
    const created = addResumeProject(resumeId, { name: 'Удаляемый', description: 'Описание' });

    expect(removeResumeProject(resumeId, created.id)).toBe(true);
    expect(listResumeProjects(resumeId).some((item) => item.id === created.id)).toBe(false);
    expect(removeResumeProject(resumeId, created.id)).toBe(false);
  });

  it('does not remove a project of another resume', () => {
    const otherResumeId = createResume({
      name: 'Other',
      lastName: 'Петров',
      firstName: 'Пётр',
    }).id;
    const created = addResumeProject(resumeId, { name: 'Чужой', description: 'Описание' });

    expect(removeResumeProject(otherResumeId, created.id)).toBe(false);
    expect(listResumeProjects(resumeId).some((item) => item.id === created.id)).toBe(true);

    removeResumeProject(resumeId, created.id);
  });

  it('removes all projects of the resume', () => {
    expect(removeAllResumeProjects(resumeId)).toBeGreaterThan(0);
    expect(listResumeProjects(resumeId)).toHaveLength(0);
    expect(removeAllResumeProjects(resumeId)).toBe(0);
  });

  it('replaces the whole list in a single transaction', () => {
    const replaced = replaceResumeProjects(resumeId, [
      { name: 'Первый', description: 'Описание первого', stack: 'TypeScript' },
      { name: 'Второй', description: 'Описание второго', role: 'Тимлид' },
    ]);

    expect(replaced.map((item) => item.name)).toEqual(['Первый', 'Второй']);
    expect(listResumeProjects(resumeId)).toHaveLength(2);
  });

  it('rolls back replacement when a row violates NOT NULL', () => {
    expect(() =>
      replaceResumeProjects(resumeId, [
        { name: 'Новый', description: 'Описание' },
        // Описание обязательно — транзакция должна откатиться.
        { name: 'Плохой', description: null as unknown as string },
      ]),
    ).toThrow();

    const items = listResumeProjects(resumeId);

    expect(items).toHaveLength(2);
    expect(items[0]?.name).toBe('Первый');
  });
});
