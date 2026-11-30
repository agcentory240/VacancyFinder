import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb, getDb } = await import('../client.js');
const {
  applyVacancyAiAnalysis,
  applyVacancyAiVerdicts,
  deleteHhVacanciesByIds,
  listExistingHhVacancyIds,
  listPreselectedVacancyIds,
  listUnviewedVacancies,
  listVacancies,
  listVacanciesPendingAiAnalysis,
  listVacanciesPendingAiFilter,
  listVacanciesPendingDetail,
  updateVacancyFullText,
  updateVacancyReview,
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

  it('returns only ids that already exist in the vacancies table', () => {
    insertVacancy('700');
    insertVacancy('701');

    expect(listExistingHhVacancyIds(['700', '701', '702', '700'])).toEqual(['700', '701']);
    expect(listExistingHhVacancyIds([])).toEqual([]);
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

describe('listVacancies', () => {
  /** Вставляет вакансию со статусом и временем парсинга. */
  function insertVacancyRow(id: string, status: string | null, parsedAt: string): void {
    getDb()
      .prepare(
        `INSERT INTO vacancies (source, id, name, status, parsed_at)
         VALUES ('hh', ?, ?, ?, ?)`,
      )
      .run(id, `Vacancy ${id}`, status, parsedAt);
  }

  it('sorts by parsed_at desc and paginates by cursor', () => {
    const insert = getDb().prepare(
      `INSERT INTO vacancies
         (source, id, name, company, description, url, status, ai_reason_first, parsed_at)
       VALUES ('hh', ?, ?, NULL, ?, ?, ?, ?, ?)`,
    );

    insert.run(
      '801',
      'Older vacancy',
      'old description',
      'https://hh.ru/vacancy/801',
      'applied',
      'Подходит по профилю',
      '2999-01-01T00:00:00.000Z',
    );
    insert.run('802', 'Middle vacancy', null, null, null, null, '2999-02-01T00:00:00.000Z');
    insert.run(
      '803',
      'Newest vacancy',
      'new description',
      'https://hh.ru/vacancy/803',
      'rejected',
      'Другое направление',
      '2999-03-01T00:00:00.000Z',
    );

    const first = listVacancies({ limit: 2, cursor: null, vacancyIds: null });

    expect(first.items.map((item) => item.id)).toEqual(['803', '802']);
    expect(first.items[0]).toEqual({
      id: '803',
      name: 'Newest vacancy',
      company: null,
      description: 'new description',
      url: 'https://hh.ru/vacancy/803',
      status: 'rejected',
      responseText: '',
      aiReason: 'Другое направление',
      aiScore: null,
      aiAnalysis: null,
      parsedAt: '2999-03-01T00:00:00.000Z',
    });
    expect(first.nextCursor).toEqual({
      parsedAt: '2999-02-01T00:00:00.000Z',
      id: '802',
    });

    const second = listVacancies({ limit: 2, cursor: first.nextCursor, vacancyIds: null });

    expect(second.items[0]?.id).toBe('801');
    expect(second.items.map((item) => item.id)).not.toContain('803');
  });

  it('returns null cursor when the page is the last one', () => {
    const page = listVacancies({ limit: 200, cursor: null, vacancyIds: null });

    expect(page.items.length).toBeGreaterThan(0);
    expect(page.nextCursor).toBeNull();
    expect(page.total).toBe(page.items.length);
  });

  it('returns vacancies of all statuses including viewed ones', () => {
    insertVacancyRow('804', 'ignored', '2998-01-01T00:00:00.000Z');
    insertVacancyRow('805', 'wrong_profile', '2998-02-01T00:00:00.000Z');
    insertVacancyRow('806', 'rejected', '2998-03-01T00:00:00.000Z');
    getDb().prepare("UPDATE vacancies SET viewed = 1 WHERE id IN ('802', '804')").run();

    const ids = listVacancies({ limit: 200, cursor: null, vacancyIds: null }).items.map(
      (item) => item.id,
    );

    expect(ids).toEqual(expect.arrayContaining(['802', '804', '805', '806']));
  });

  it('limits selection by vacancy ids', () => {
    const page = listVacancies({
      limit: 200,
      cursor: null,
      vacancyIds: ['801', '803', 'missing'],
    });

    expect(page.items.map((item) => item.id).sort()).toEqual(['801', '803']);
    expect(page.total).toBe(2);
  });

  it('filters by minimum ai score', () => {
    insertVacancyRow('807', null, '2996-01-01T00:00:00.000Z');
    insertVacancyRow('808', null, '2996-02-01T00:00:00.000Z');
    insertVacancyRow('809', null, '2996-03-01T00:00:00.000Z');
    getDb()
      .prepare(
        `UPDATE vacancies
         SET ai_score = CASE id
           WHEN '807' THEN 30
           WHEN '808' THEN 55
           ELSE 90
         END
         WHERE id IN ('807', '808', '809')`,
      )
      .run();

    const page = listVacancies({ limit: 200, cursor: null, vacancyIds: null, minScore: 40 });
    const ids = page.items.map((item) => item.id);

    expect(ids).toEqual(expect.arrayContaining(['808', '809']));
    expect(ids).not.toContain('807');
    expect(page.total).toBe(page.items.length);
  });

  it('returns all scored and unscored vacancies when min score is not set', () => {
    const page = listVacancies({ limit: 200, cursor: null, vacancyIds: null });

    expect(page.items.map((item) => item.id)).toEqual(
      expect.arrayContaining(['807', '808', '809']),
    );
  });

  it('returns only unmarked vacancies when unmarkedOnly is true', () => {
    insertVacancyRow('813', null, '2994-01-01T00:00:00.000Z');
    insertVacancyRow('814', 'applied', '2994-02-01T00:00:00.000Z');
    insertVacancyRow('815', 'rejected', '2994-03-01T00:00:00.000Z');

    const page = listVacancies({
      limit: 200,
      cursor: null,
      vacancyIds: ['813', '814', '815'],
      unmarkedOnly: true,
    });

    expect(page.items.map((item) => item.id)).toEqual(['813']);
    expect(page.total).toBe(1);
  });

  it('returns only vacancies with the given status', () => {
    insertVacancyRow('816', 'applied', '2993-01-01T00:00:00.000Z');
    insertVacancyRow('817', 'applied', '2993-02-01T00:00:00.000Z');
    insertVacancyRow('818', 'ignored', '2993-03-01T00:00:00.000Z');

    const page = listVacancies({
      limit: 200,
      cursor: null,
      vacancyIds: ['816', '817', '818'],
      status: 'applied',
    });

    expect(page.items.map((item) => item.id)).toEqual(['817', '816']);
    expect(page.total).toBe(2);
  });

  it('excludes rejected vacancies when includeRejected is false', () => {
    insertVacancyRow('810', 'rejected', '2995-01-01T00:00:00.000Z');
    insertVacancyRow('811', 'applied', '2995-02-01T00:00:00.000Z');
    insertVacancyRow('812', null, '2995-03-01T00:00:00.000Z');

    const page = listVacancies({
      limit: 200,
      cursor: null,
      vacancyIds: ['810', '811', '812'],
      includeRejected: false,
    });
    const ids = page.items.map((item) => item.id);

    expect(ids).toEqual(expect.arrayContaining(['811', '812']));
    expect(ids).not.toContain('810');
    expect(page.total).toBe(2);
  });

  it('returns empty page for empty vacancy ids', () => {
    const page = listVacancies({ limit: 200, cursor: null, vacancyIds: [] });

    expect(page.items).toEqual([]);
    expect(page.total).toBe(0);
    expect(page.nextCursor).toBeNull();
  });
});

describe('updateVacancyReview', () => {
  it('sets status and viewed flag', () => {
    upsertHhVacancies([
      { id: '901', url: null, name: 'Review me', company: null, description: null },
    ]);

    expect(updateVacancyReview('901', { status: 'ignored', viewed: true })).toBe(true);

    const row = getDb()
      .prepare('SELECT status, viewed FROM vacancies WHERE id = ?')
      .get('901') as unknown as { status: string | null; viewed: number };

    expect(row).toEqual({ status: 'ignored', viewed: 1 });

    expect(updateVacancyReview('901', { status: 'wrong_profile', viewed: true })).toBe(true);

    const updated = getDb()
      .prepare('SELECT status, viewed FROM vacancies WHERE id = ?')
      .get('901') as unknown as { status: string | null; viewed: number };

    expect(updated).toEqual({ status: 'wrong_profile', viewed: 1 });
  });

  it('returns false for unknown vacancy', () => {
    expect(updateVacancyReview('missing', { status: 'ignored', viewed: true })).toBe(false);
  });

  it('saves response text and keeps it when not passed', () => {
    upsertHhVacancies([
      { id: '902', url: null, name: 'With response', company: null, description: null },
    ]);

    expect(
      updateVacancyReview('902', {
        status: 'applied',
        viewed: true,
        responseText: 'Помечен откликнувшимся без отклика',
      }),
    ).toBe(true);

    const row = getDb()
      .prepare('SELECT status, response_text FROM vacancies WHERE id = ?')
      .get('902') as unknown as { status: string | null; response_text: string };

    expect(row).toEqual({
      status: 'applied',
      response_text: 'Помечен откликнувшимся без отклика',
    });

    expect(updateVacancyReview('902', { status: 'applied', viewed: true })).toBe(true);

    const kept = getDb()
      .prepare('SELECT response_text FROM vacancies WHERE id = ?')
      .get('902') as unknown as { response_text: string };

    expect(kept.response_text).toBe('Помечен откликнувшимся без отклика');
  });
});

describe('listUnviewedVacancies', () => {
  it('returns unviewed hh vacancies regardless of ai_filtered', () => {
    upsertHhVacancies([
      { id: '1201', url: null, name: 'Viewed', company: null, description: null },
      { id: '1202', url: null, name: 'Already filtered', company: null, description: null },
      { id: '1203', url: null, name: 'Pending', company: null, description: 'PHP' },
    ]);
    getDb().prepare("UPDATE vacancies SET viewed = 1 WHERE id = '1201'").run();
    getDb().prepare("UPDATE vacancies SET ai_filtered = 1 WHERE id = '1202'").run();

    const pending = listUnviewedVacancies();
    const ids = pending.map((item) => item.id);

    expect(ids).not.toContain('1201');
    expect(ids).toContain('1202');
    expect(ids).toContain('1203');
    expect(pending.find((item) => item.id === '1203')).toMatchObject({
      name: 'Pending',
      description: 'PHP',
    });
  });
});

describe('detail parsing and AI analysis', () => {
  it('selects only unmarked vacancies with url and without full text', () => {
    upsertHhVacancies([
      { id: '1301', url: 'https://hh.ru/vacancy/1301', name: 'Pending detail', company: null, description: null },
      { id: '1302', url: 'https://hh.ru/vacancy/1302', name: 'Marked', company: null, description: null },
    ]);
    getDb().prepare("UPDATE vacancies SET status = 'ignored' WHERE id = '1302'").run();

    const ids = listVacanciesPendingDetail().map((item) => item.id);

    expect(ids).toContain('1301');
    expect(ids).not.toContain('1302');
  });

  it('saves full text and responded flag', () => {
    upsertHhVacancies([
      { id: '1303', url: 'https://hh.ru/vacancy/1303', name: 'With text', company: null, description: null },
    ]);

    expect(updateVacancyFullText('1303', 'Полный текст вакансии', true)).toBe(true);

    const row = getDb()
      .prepare('SELECT vacancy_full_text, responded FROM vacancies WHERE id = ?')
      .get('1303') as unknown as { vacancy_full_text: string; responded: number };

    expect(row).toEqual({ vacancy_full_text: 'Полный текст вакансии', responded: 1 });
    expect(listVacanciesPendingAiAnalysis().map((item) => item.id)).toContain('1303');
  });

  it('applies AI analysis and excludes vacancy from pending', () => {
    upsertHhVacancies([
      { id: '1304', url: 'https://hh.ru/vacancy/1304', name: 'Analyzed', company: null, description: null },
    ]);
    updateVacancyFullText('1304', 'Текст вакансии', false);

    expect(
      applyVacancyAiAnalysis([{ id: '1304', score: 73, analysis: 'Подходит частично' }]),
    ).toBe(1);

    const row = getDb()
      .prepare('SELECT ai_score, ai_analysis, ai_analyzed FROM vacancies WHERE id = ?')
      .get('1304') as unknown as {
      ai_score: number;
      ai_analysis: string;
      ai_analyzed: number;
    };

    expect(row).toEqual({ ai_score: 73, ai_analysis: 'Подходит частично', ai_analyzed: 1 });
    expect(listVacanciesPendingAiAnalysis().map((item) => item.id)).not.toContain('1304');
  });

  it('does nothing for empty analysis results', () => {
    expect(applyVacancyAiAnalysis([])).toBe(0);
  });

  it('limits scoped selection to preselected vacancies', () => {
    upsertHhVacancies([
      {
        id: '1401',
        url: 'https://hh.ru/vacancy/1401',
        name: 'Preselected',
        company: null,
        description: null,
      },
      {
        id: '1402',
        url: 'https://hh.ru/vacancy/1402',
        name: 'Not preselected',
        company: null,
        description: null,
      },
    ]);
    getDb().prepare("UPDATE vacancies SET ai_filtered = 1 WHERE id = '1401'").run();

    const preselected = listPreselectedVacancyIds(['1401', '1402']);

    expect(preselected).toEqual(['1401']);
    expect(listVacanciesPendingDetail(preselected).map((item) => item.id)).toEqual(['1401']);
    expect(listVacanciesPendingDetail([])).toEqual([]);
  });
});
