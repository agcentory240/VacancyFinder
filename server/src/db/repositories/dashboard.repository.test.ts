import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb } = await import('../client.js');
const { DASHBOARD_SUITABLE_MIN_SCORE, getDashboardCounters } =
  await import('./dashboard.repository.js');
const { createResume } = await import('./resume.repository.js');
const { applyVacancyAiAnalysis, updateVacancyReview, upsertHhVacancies } =
  await import('./vacancy.repository.js');

beforeAll(() => {
  migrate();
});

afterAll(() => {
  closeDb();
});

describe('dashboard repository', () => {
  it('returns zeros for an empty base', () => {
    expect(getDashboardCounters()).toEqual({
      totalVacancies: 0,
      totalResumes: 0,
      totalSelected: 0,
      totalApplied: 0,
      newSelected: 0,
    });
  });

  it('counts vacancies, resumes, selected, applied and new suitable vacancies', () => {
    createResume({
      name: 'Dashboard fixture',
      lastName: 'Петров',
      firstName: 'Пётр',
      position: 'Frontend-разработчик',
      specializations: 'React, TypeScript',
      about: 'Опыт разработки интерфейсов.',
    });

    upsertHhVacancies([
      {
        id: 'dash-1',
        url: 'https://hh.ru/vacancy/dash-1',
        name: 'Вакансия 1',
        company: null,
        description: null,
      },
      {
        id: 'dash-2',
        url: 'https://hh.ru/vacancy/dash-2',
        name: 'Вакансия 2',
        company: null,
        description: null,
      },
      {
        id: 'dash-3',
        url: 'https://hh.ru/vacancy/dash-3',
        name: 'Вакансия 3',
        company: null,
        description: null,
      },
    ]);

    applyVacancyAiAnalysis([
      { id: 'dash-1', score: 80, analysis: 'Подходит' },
      { id: 'dash-2', score: DASHBOARD_SUITABLE_MIN_SCORE - 20, analysis: 'Не подходит' },
      { id: 'dash-3', score: 50, analysis: 'Подходит' },
    ]);

    expect(getDashboardCounters()).toEqual({
      totalVacancies: 3,
      totalResumes: 1,
      totalSelected: 2,
      totalApplied: 0,
      newSelected: 2,
    });

    updateVacancyReview('dash-3', { status: 'applied', viewed: true });

    expect(getDashboardCounters()).toEqual({
      totalVacancies: 3,
      totalResumes: 1,
      totalSelected: 2,
      totalApplied: 1,
      newSelected: 1,
    });
  });

  it('respects a custom suitability threshold', () => {
    expect(getDashboardCounters(90)).toMatchObject({
      totalSelected: 0,
      newSelected: 0,
      totalApplied: 1,
    });
  });
});
