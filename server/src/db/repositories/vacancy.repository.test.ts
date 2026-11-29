import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb, getDb } = await import('../client.js');
const {
  applyVacancyAiAnalysis,
  applyVacancyAiVerdicts,
  deleteHhVacanciesByIds,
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
  /** Дополнительные видимые статусы: все статусы, переключаемые фильтрами. */
  const ALL_STATUSES = ['ignored', 'wrong_profile', 'rejected'] as const;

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

    const first = listVacancies({
      limit: 2,
      cursor: null,
      extraStatuses: [...ALL_STATUSES],
      includeViewed: true,
    });

    expect(first.items.map((item) => item.id)).toEqual(['803', '802']);
    expect(first.items[0]).toEqual({
      id: '803',
      name: 'Newest vacancy',
      company: null,
      description: 'new description',
      url: 'https://hh.ru/vacancy/803',
      status: 'rejected',
      aiReason: 'Другое направление',
      aiScore: null,
      aiAnalysis: null,
      parsedAt: '2999-03-01T00:00:00.000Z',
    });
    expect(first.nextCursor).toEqual({
      parsedAt: '2999-02-01T00:00:00.000Z',
      id: '802',
    });

    const second = listVacancies({
      limit: 2,
      cursor: first.nextCursor,
      extraStatuses: [...ALL_STATUSES],
      includeViewed: true,
    });

    expect(second.items[0]?.id).toBe('801');
    expect(second.items.map((item) => item.id)).not.toContain('803');
  });

  it('returns null cursor when the page is the last one', () => {
    const page = listVacancies({
      limit: 200,
      cursor: null,
      extraStatuses: [...ALL_STATUSES],
      includeViewed: true,
    });

    expect(page.items.length).toBeGreaterThan(0);
    expect(page.nextCursor).toBeNull();
    expect(page.total).toBe(page.items.length);
  });

  it('hides rejected vacancies unless requested', () => {
    const withoutRejected = listVacancies({
      limit: 200,
      cursor: null,
      extraStatuses: ['ignored', 'wrong_profile'],
      includeViewed: true,
    });
    const withRejected = listVacancies({
      limit: 200,
      cursor: null,
      extraStatuses: [...ALL_STATUSES],
      includeViewed: true,
    });

    expect(withoutRejected.items.some((item) => item.id === '803')).toBe(false);
    expect(withRejected.items.some((item) => item.id === '803')).toBe(true);
    expect(withRejected.total).toBeGreaterThan(withoutRejected.total);
    expect(withoutRejected.total).toBe(withoutRejected.items.length);
  });

  it('hides ignored vacancies when the toggle is off', () => {
    insertVacancyRow('804', 'ignored', '2998-01-01T00:00:00.000Z');
    insertVacancyRow('805', 'wrong_profile', '2998-02-01T00:00:00.000Z');

    const withoutIgnored = listVacancies({
      limit: 200,
      cursor: null,
      extraStatuses: ['wrong_profile', 'rejected'],
      includeViewed: true,
    });
    const withIgnored = listVacancies({
      limit: 200,
      cursor: null,
      extraStatuses: [...ALL_STATUSES],
      includeViewed: true,
    });

    expect(withoutIgnored.items.some((item) => item.id === '804')).toBe(false);
    expect(withIgnored.items.some((item) => item.id === '804')).toBe(true);
  });

  it('hides wrong_profile vacancies when the toggle is off', () => {
    const withoutWrongProfile = listVacancies({
      limit: 200,
      cursor: null,
      extraStatuses: ['ignored', 'rejected'],
      includeViewed: true,
    });
    const withWrongProfile = listVacancies({
      limit: 200,
      cursor: null,
      extraStatuses: [...ALL_STATUSES],
      includeViewed: true,
    });

    expect(withoutWrongProfile.items.some((item) => item.id === '805')).toBe(false);
    expect(withWrongProfile.items.some((item) => item.id === '805')).toBe(true);
  });

  it('combines status and viewed filters with AND', () => {
    getDb().prepare("UPDATE vacancies SET viewed = 1 WHERE id = '804'").run();

    const viewedIgnoredShown = listVacancies({
      limit: 200,
      cursor: null,
      extraStatuses: ['ignored'],
      includeViewed: true,
    });
    const viewedIgnoredHidden = listVacancies({
      limit: 200,
      cursor: null,
      extraStatuses: ['ignored'],
      includeViewed: false,
    });

    expect(viewedIgnoredShown.items.some((item) => item.id === '804')).toBe(true);
    expect(viewedIgnoredHidden.items.some((item) => item.id === '804')).toBe(false);
  });

  it('hides viewed vacancies by default', () => {
    getDb().prepare("UPDATE vacancies SET viewed = 1 WHERE id = '802'").run();

    const withoutViewed = listVacancies({
      limit: 200,
      cursor: null,
      extraStatuses: [...ALL_STATUSES],
      includeViewed: false,
    });
    const withViewed = listVacancies({
      limit: 200,
      cursor: null,
      extraStatuses: [...ALL_STATUSES],
      includeViewed: true,
    });

    expect(withoutViewed.items.some((item) => item.id === '802')).toBe(false);
    expect(withViewed.items.some((item) => item.id === '802')).toBe(true);
    expect(withViewed.total).toBeGreaterThan(withoutViewed.total);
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
});
