import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb, getDb } = await import('../client.js');
const {
  applyVacancyAiVerdicts,
  deleteHhVacanciesByIds,
  listVacanciesPendingAiFilter,
  upsertHhVacancies,
} = await import('./vacancy.repository.js');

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
      .prepare('SELECT url, viewed, status, ai_filtered, ai_reason_first FROM vacancies WHERE id = ?')
      .get('500') as unknown as {
      url: string | null;
      viewed: number;
      status: string | null;
      ai_filtered: number;
      ai_reason_first: string | null;
    };

    expect(row).toEqual({
      url: 'https://hh.ru/vacancy/500',
      viewed: 0,
      status: null,
      ai_filtered: 0,
      ai_reason_first: null,
    });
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

describe('upsertHhVacancies', () => {
  it('inserts new vacancies and counts them', () => {
    const result = upsertHhVacancies([
      {
        id: '600',
        url: 'https://hh.ru/vacancy/600',
        name: 'Backend Node.js',
        company: 'ООО Ромашка',
        description: 'Разработка API',
      },
    ]);

    expect(result).toEqual({ inserted: 1, updated: 0 });

    const row = getDb()
      .prepare('SELECT name, company, description, url FROM vacancies WHERE id = ?')
      .get('600') as unknown as {
      name: string;
      company: string | null;
      description: string | null;
      url: string | null;
    };

    expect(row).toEqual({
      name: 'Backend Node.js',
      company: 'ООО Ромашка',
      description: 'Разработка API',
      url: 'https://hh.ru/vacancy/600',
    });
  });

  it('updates content but keeps user fields on repeat', () => {
    getDb()
      .prepare("UPDATE vacancies SET viewed = 1, status = 'applied', ai_filtered = 1 WHERE id = ?")
      .run('600');

    const result = upsertHhVacancies([
      {
        id: '600',
        url: 'https://hh.ru/vacancy/600',
        name: 'Backend Node.js (обновлено)',
        company: null,
        description: null,
      },
    ]);

    expect(result).toEqual({ inserted: 0, updated: 1 });

    const row = getDb()
      .prepare(
        'SELECT name, company, description, viewed, status, ai_filtered FROM vacancies WHERE id = ?',
      )
      .get('600') as unknown as {
      name: string;
      company: string | null;
      description: string | null;
      viewed: number;
      status: string | null;
      ai_filtered: number;
    };

    expect(row).toEqual({
      name: 'Backend Node.js (обновлено)',
      company: 'ООО Ромашка',
      description: 'Разработка API',
      viewed: 1,
      status: 'applied',
      ai_filtered: 1,
    });
  });

  it('ignores empty ids', () => {
    expect(
      upsertHhVacancies([{ id: '  ', url: null, name: 'x', company: null, description: null }]),
    ).toEqual({ inserted: 0, updated: 0 });
  });
});

describe('vacancy AI filter fields', () => {
  it('returns only not filtered hh vacancies from the list', () => {
    upsertHhVacancies([
      { id: '700', url: null, name: 'PHP dev', company: null, description: 'PHP' },
      { id: '701', url: null, name: 'Go dev', company: null, description: 'Golang' },
    ]);
    upsertHhVacancies([
      { id: '702', url: null, name: 'Other', company: null, description: null },
    ]);
    getDb().prepare("UPDATE vacancies SET ai_filtered = 1 WHERE id = '701'").run();

    const pending = listVacanciesPendingAiFilter(['700', '701', '702', 'missing']);

    expect(pending.map((item) => item.id)).toEqual(['700', '702']);
  });

  it('applies rejected verdict with status and viewed', () => {
    const changed = applyVacancyAiVerdicts([
      { id: '700', rejected: true, reason: 'Требуется PHP' },
    ]);

    expect(changed).toBe(1);

    const row = getDb()
      .prepare('SELECT ai_filtered, ai_reason_first, status, viewed FROM vacancies WHERE id = ?')
      .get('700') as unknown as {
      ai_filtered: number;
      ai_reason_first: string | null;
      status: string | null;
      viewed: number;
    };

    expect(row).toEqual({
      ai_filtered: 1,
      ai_reason_first: 'Требуется PHP',
      status: 'rejected',
      viewed: 1,
    });
  });

  it('keeps user status for accepted verdict', () => {
    applyVacancyAiVerdicts([{ id: '702', rejected: false, reason: 'Подходит по профилю' }]);

    const row = getDb()
      .prepare('SELECT ai_filtered, ai_reason_first, status, viewed FROM vacancies WHERE id = ?')
      .get('702') as unknown as {
      ai_filtered: number;
      ai_reason_first: string | null;
      status: string | null;
      viewed: number;
    };

    expect(row).toEqual({
      ai_filtered: 1,
      ai_reason_first: 'Подходит по профилю',
      status: null,
      viewed: 0,
    });
  });

  it('does not override manual status on rejected verdict', () => {
    upsertHhVacancies([
      { id: '703', url: null, name: 'Manual', company: null, description: null },
    ]);
    getDb().prepare("UPDATE vacancies SET status = 'applied', viewed = 1 WHERE id = '703'").run();

    applyVacancyAiVerdicts([{ id: '703', rejected: true, reason: 'Другое направление' }]);

    const row = getDb()
      .prepare('SELECT ai_filtered, ai_reason_first, status, viewed FROM vacancies WHERE id = ?')
      .get('703') as unknown as {
      ai_filtered: number;
      ai_reason_first: string | null;
      status: string | null;
      viewed: number;
    };

    expect(row).toEqual({
      ai_filtered: 1,
      ai_reason_first: 'Другое направление',
      status: 'applied',
      viewed: 1,
    });
  });

  it('does nothing for empty verdicts', () => {
    expect(applyVacancyAiVerdicts([])).toBe(0);
  });
});
