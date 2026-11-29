import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb, getDb } = await import('../client.js');
const { deleteHhVacanciesByIds } = await import('./vacancy.repository.js');

beforeAll(() => {
  migrate();
});

afterAll(() => {
  closeDb();
});

/** Вставляет вакансию-фикстуру. */
function insertVacancy(id: string, source = 'hh'): void {
  getDb()
    .prepare('INSERT INTO vacancies (source, id, name) VALUES (?, ?, ?)')
    .run(source, id, `Vacancy ${id}`);
}

describe('vacancy repository', () => {
  it('deletes only hh vacancies by ids', () => {
    insertVacancy('100');
    insertVacancy('200');
    insertVacancy('300');
    insertVacancy('400', 'other');

    expect(deleteHhVacanciesByIds(['100', '200', 'missing'])).toBe(2);

    const rows = getDb()
      .prepare('SELECT source, id FROM vacancies ORDER BY source, id')
      .all() as unknown as Array<{ source: string; id: string }>;

    expect(rows).toEqual([
      { source: 'hh', id: '300' },
      { source: 'other', id: '400' },
    ]);
  });

  it('does nothing for an empty list', () => {
    expect(deleteHhVacanciesByIds([])).toBe(0);
  });

  it('stores url and defaults user fields', () => {
    getDb()
      .prepare('INSERT INTO vacancies (source, id, name, url) VALUES (?, ?, ?, ?)')
      .run('hh', '500', 'Vacancy 500', 'https://hh.ru/vacancy/500');

    const row = getDb()
      .prepare('SELECT url, viewed, status FROM vacancies WHERE id = ?')
      .get('500') as unknown as {
      url: string | null;
      viewed: number;
      status: string | null;
    };

    expect(row).toEqual({ url: 'https://hh.ru/vacancy/500', viewed: 0, status: null });
  });

  it('rejects unknown vacancy status', () => {
    expect(() =>
      getDb()
        .prepare('INSERT INTO vacancies (source, id, name, status) VALUES (?, ?, ?, ?)')
        .run('hh', '501', 'Vacancy 501', 'unknown'),
    ).toThrow();
  });

  it('accepts rejected vacancy status', () => {
    getDb()
      .prepare('INSERT INTO vacancies (source, id, name, status) VALUES (?, ?, ?, ?)')
      .run('hh', '502', 'Vacancy 502', 'rejected');

    const row = getDb()
      .prepare('SELECT status FROM vacancies WHERE id = ?')
      .get('502') as unknown as { status: string | null };

    expect(row.status).toBe('rejected');
  });
});
