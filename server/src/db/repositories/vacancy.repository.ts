// Вакансии (таблица vacancies). SQL только здесь, в сервисах — вызов функций репозитория.
import { getDb } from '../client.js';

/**
 * Сколько id передавать в одном `IN (...)`: держимся ниже лимита параметров SQLite
 * и правила «пачками не более 500 строк» из server/AGENTS.md.
 */
const MAX_IDS_PER_QUERY = 500;

/** Данные вакансии hh, полученные из выдачи. */
export interface VacancyUpsertItem {
  id: string;
  url: string | null;
  name: string;
  company: string | null;
  description: string | null;
}

/** Вакансия, ещё не проверенная ИИ-фильтром по стоп-словам. */
export interface VacancyAiCandidate {
  id: string;
  name: string;
  company: string | null;
  description: string | null;
  /** Полный текст вакансии, если был собран отдельным проходом. */
  fullText: string | null;
}

/** Вердикт ИИ по одной вакансии. */
export interface VacancyAiVerdict {
  id: string;
  /** true — вакансия отклоняется: другое направление или стоп-слово в тексте. */
  rejected: boolean;
  /** Краткая причина решения. */
  reason: string;
}

/** Вакансия, которой нужен сбор полного текста через браузер. */
export interface VacancyDetailCandidate {
  id: string;
  url: string;
  name: string;
  company: string | null;
}

/** Вакансия с полным текстом, готовая к детальному ИИ-анализу. */
export interface VacancyAiAnalysisCandidate {
  id: string;
  name: string;
  company: string | null;
  fullText: string;
}

/** Результат детального ИИ-анализа одной вакансии. */
export interface VacancyAiAnalysisResult {
  id: string;
  /** Процент соответствия, 0..100. */
  score: number;
  /** Текст анализа с рекомендациями. */
  analysis: string;
}

/** Результат upsert: сколько строк добавлено и сколько обновлено. */
export interface VacancyUpsertResult {
  inserted: number;
  updated: number;
}

/** Обновление решения пользователя по вакансии. */
export interface VacancyReviewUpdate {
  /** Новый статус: `applied`, `wrong_profile`, `ignored`, `rejected`. */
  status: string;
  /** true — отметить вакансию просмотренной. */
  viewed: boolean;
  /** Новый текст отклика; null/undefined — оставить прежний. */
  responseText?: string | null;
}

/** Позиция курсора списка: время фиксации и id вакансии (сортировка DESC). */
export interface VacancyListCursor {
  parsedAt: string;
  id: string;
}

/** Параметры выборки списка найденных вакансий. */
export interface VacancyListParams {
  /** Размер страницы, 1..200. */
  limit: number;
  /** Позиция, с которой продолжается выборка; null — с начала. */
  cursor: VacancyListCursor | null;
  /**
   * Ограничить выборку вакансиями с этими id (связь с резюме через артефакты).
   * null — без ограничения (все вакансии); пустой массив — пустая выборка.
   */
  vacancyIds: readonly string[] | null;
  /**
   * Минимальный процент соответствия из детального анализа (0..100).
   * null или не задан — без фильтра по скору; вакансии без оценки отбрасываются.
   */
  minScore?: number | null;
  /**
   * Включать вакансии со статусом `rejected`. Не задано или `true` — включать;
   * `false` — исключать отклонённые.
   */
  includeRejected?: boolean;
  /**
   * Только вакансии без статуса (не размеченные). Не задано или `false` —
   * без фильтра; `true` — `status IS NULL`.
   */
  unmarkedOnly?: boolean;
  /**
   * Только вакансии с этим статусом (`applied`, `wrong_profile`, `ignored`, `rejected`).
   * null или не задан — без фильтра по статусу.
   */
  status?: string | null;
}

/** Строка списка найденных вакансий. */
export interface VacancyListItem {
  id: string;
  name: string;
  company: string | null;
  description: string | null;
  url: string | null;
  status: string | null;
  /** Текст отклика; пустая строка — отклик не составлен. */
  responseText: string;
  /** Краткий ответ ИИ-фильтра; null — ещё не проверялась. */
  aiReason: string | null;
  /** Процент соответствия из детального анализа; null — не выполнялся. */
  aiScore: number | null;
  /** Текст детального анализа; null — не выполнялся. */
  aiAnalysis: string | null;
  /** Время последней фиксации парсером, ISO-8601 UTC. */
  parsedAt: string;
}

/** Страница списка найденных вакансий. */
export interface VacancyListPage {
  items: VacancyListItem[];
  /** Всего вакансий с учётом фильтров (без учёта пагинации). */
  total: number;
  /** Курсор следующей страницы; null — данных больше нет. */
  nextCursor: VacancyListCursor | null;
}

interface VacancyAiCandidateRow {
  id: string;
  name: string;
  company: string | null;
  description: string | null;
  vacancy_full_text: string | null;
}

interface VacancyListRow {
  id: string;
  name: string;
  company: string | null;
  description: string | null;
  url: string | null;
  status: string | null;
  response_text: string;
  ai_reason_first: string | null;
  ai_score: number | null;
  ai_analysis: string | null;
  parsed_at: string;
}

/** Делит список на пачки заданного размера. */
function chunk<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }

  return result;
}

/** Очищает список id: trim, отбрасывание пустых, удаление дублей с сохранением порядка. */
function normalizeIds(ids: readonly string[]): string[] {
  const unique = new Set<string>();

  for (const raw of ids) {
    const id = raw.trim();

    if (id !== '') {
      unique.add(id);
    }
  }

  return [...unique];
}

/**
 * Возвращает те из переданных id, которые уже есть в таблице `vacancies` (источник hh).
 * Сбор использует этот список, чтобы пропускать уже известные вакансии.
 */
export function listExistingHhVacancyIds(vacancyIds: readonly string[]): string[] {
  const unique = normalizeIds(vacancyIds);

  if (unique.length === 0) {
    return [];
  }

  const db = getDb();
  const result: string[] = [];

  for (const batch of chunk(unique, MAX_IDS_PER_QUERY)) {
    const placeholders = batch.map(() => '?').join(', ');
    const rows = db
      .prepare(
        `SELECT id
         FROM vacancies
         WHERE source = 'hh' AND id IN (${placeholders})
         ORDER BY id ASC`,
      )
      .all(...batch) as unknown as Array<{ id: string }>;

    for (const row of rows) {
      result.push(row.id);
    }
  }

  return result;
}

/**
 * Удаляет вакансии источника hh по id (id вакансии на hh.ru).
 * Пустой список — ничего не делает. Возвращает число удалённых строк.
 */
export function deleteHhVacanciesByIds(vacancyIds: readonly string[]): number {
  const unique = normalizeIds(vacancyIds);

  if (unique.length === 0) {
    return 0;
  }

  const placeholders = unique.map(() => '?').join(', ');
  const result = getDb()
    .prepare(`DELETE FROM vacancies WHERE source = 'hh' AND id IN (${placeholders})`)
    .run(...unique);

  return Number(result.changes);
}

/**
 * Добавляет новые вакансии hh и обновляет содержимое уже известных.
 * Пользовательские поля (`viewed`, `status`, AI-фильтр) не перетираются.
 */
export function upsertHhVacancies(items: readonly VacancyUpsertItem[]): VacancyUpsertResult {
  const unique = new Map<string, VacancyUpsertItem>();

  for (const item of items) {
    const id = item.id.trim();

    if (id === '') {
      continue;
    }

    unique.set(id, {
      id,
      url: item.url,
      name: item.name.trim() || `Вакансия ${id}`,
      company: item.company,
      description: item.description,
    });
  }

  if (unique.size === 0) {
    return { inserted: 0, updated: 0 };
  }

  const db = getDb();
  const entries = [...unique.values()];
  const parsedAt = new Date().toISOString();
  let inserted = 0;

  db.exec('BEGIN');

  try {
    const upsert = db.prepare(
      `INSERT INTO vacancies (id, source, name, company, description, vacancy_full_text, url, parsed_at)
       VALUES (?, 'hh', ?, ?, ?, '', ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         name = excluded.name,
         company = COALESCE(excluded.company, vacancies.company),
         description = COALESCE(excluded.description, vacancies.description),
         url = COALESCE(excluded.url, vacancies.url),
         parsed_at = excluded.parsed_at`,
    );

    for (const batch of chunk(entries, MAX_IDS_PER_QUERY)) {
      const placeholders = batch.map(() => '?').join(', ');
      const existing = db
        .prepare(`SELECT id FROM vacancies WHERE id IN (${placeholders})`)
        .all(...batch.map((entry) => entry.id)) as unknown as Array<{ id: string }>;
      const existingIds = new Set(existing.map((row) => row.id));

      for (const entry of batch) {
        if (!existingIds.has(entry.id)) {
          inserted++;
        }

        upsert.run(entry.id, entry.name, entry.company, entry.description, entry.url, parsedAt);
      }
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return { inserted, updated: unique.size - inserted };
}

/**
 * Возвращает вакансии hh из переданного списка id, ещё не проверенные ИИ-фильтром
 * (`ai_filtered = 0`). Порядок — по id.
 */
export function listVacanciesPendingAiFilter(
  vacancyIds: readonly string[],
): VacancyAiCandidate[] {
  const unique = normalizeIds(vacancyIds);

  if (unique.length === 0) {
    return [];
  }

  const db = getDb();
  const result: VacancyAiCandidate[] = [];

  for (const batch of chunk(unique, MAX_IDS_PER_QUERY)) {
    const placeholders = batch.map(() => '?').join(', ');
    const rows = db
      .prepare(
        `SELECT id, name, company, description, vacancy_full_text
         FROM vacancies
         WHERE source = 'hh' AND ai_filtered = 0 AND id IN (${placeholders})
         ORDER BY id ASC`,
      )
      .all(...batch) as unknown as VacancyAiCandidateRow[];

    for (const row of rows) {
      result.push({
        id: row.id,
        name: row.name,
        company: row.company,
        description: row.description,
        fullText: row.vacancy_full_text,
      });
    }
  }

  return result;
}

/**
 * Возвращает все вакансии hh, которые ещё не просмотрены пользователем
 * (`viewed = 0`). Используется ручным запуском фильтрации из списка вакансий:
 * `ai_filtered` намеренно не учитывается, чтобы можно было повторно прогнать
 * уже проверенные вакансии. Порядок — по id.
 */
export function listUnviewedVacancies(): VacancyAiCandidate[] {
  const rows = getDb()
    .prepare(
      `SELECT id, name, company, description, vacancy_full_text
       FROM vacancies
       WHERE source = 'hh' AND viewed = 0
       ORDER BY id ASC`,
    )
    .all() as unknown as VacancyAiCandidateRow[];

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    company: row.company,
    description: row.description,
    fullText: row.vacancy_full_text,
  }));
}

/**
 * id вакансий, прошедших предварительный ИИ-фильтр и оставшихся «Не размечено»
 * (`ai_filtered = 1 AND status IS NULL`). Автоматический детальный проход
 * использует этот список, чтобы не брать вакансии, не участвовавшие в отборе.
 */
export function listPreselectedVacancyIds(vacancyIds: readonly string[]): string[] {
  const unique = normalizeIds(vacancyIds);

  if (unique.length === 0) {
    return [];
  }

  const db = getDb();
  const result: string[] = [];

  for (const batch of chunk(unique, MAX_IDS_PER_QUERY)) {
    const placeholders = batch.map(() => '?').join(', ');
    const rows = db
      .prepare(
        `SELECT id
         FROM vacancies
         WHERE source = 'hh'
           AND ai_filtered = 1
           AND status IS NULL
           AND id IN (${placeholders})
         ORDER BY id ASC`,
      )
      .all(...batch) as unknown as Array<{ id: string }>;

    for (const row of rows) {
      result.push(row.id);
    }
  }

  return result;
}

/**
 * Вакансии «Не размечено» (`status IS NULL`), которым нужен сбор полного текста:
 * есть URL, текст ещё не собран, детальный анализ не выполнялся.
 * `vacancyIds` ограничивает выборку конкретными вакансиями (например, прошедшими
 * предварительный фильтр); без аргумента выбираются все подходящие.
 */
export function listVacanciesPendingDetail(
  vacancyIds?: readonly string[],
): VacancyDetailCandidate[] {
  const db = getDb();
  const conditions = [
    "source = 'hh'",
    'status IS NULL',
    'ai_analyzed = 0',
    "url IS NOT NULL AND TRIM(url) <> ''",
    "(vacancy_full_text IS NULL OR TRIM(vacancy_full_text) = '')",
  ];
  const columns = 'id, url, name, company';

  if (vacancyIds === undefined) {
    const rows = db
      .prepare(
        `SELECT ${columns}
         FROM vacancies
         WHERE ${conditions.join(' AND ')}
         ORDER BY id ASC`,
      )
      .all() as unknown as Array<{
      id: string;
      url: string;
      name: string;
      company: string | null;
    }>;

    return rows.map((row) => ({
      id: row.id,
      url: row.url,
      name: row.name,
      company: row.company,
    }));
  }

  const unique = normalizeIds(vacancyIds);

  if (unique.length === 0) {
    return [];
  }

  const result: VacancyDetailCandidate[] = [];

  for (const batch of chunk(unique, MAX_IDS_PER_QUERY)) {
    const placeholders = batch.map(() => '?').join(', ');
    const rows = db
      .prepare(
        `SELECT ${columns}
         FROM vacancies
         WHERE ${conditions.join(' AND ')}
           AND id IN (${placeholders})
         ORDER BY id ASC`,
      )
      .all(...batch) as unknown as Array<{
      id: string;
      url: string;
      name: string;
      company: string | null;
    }>;

    for (const row of rows) {
      result.push({
        id: row.id,
        url: row.url,
        name: row.name,
        company: row.company,
      });
    }
  }

  return result;
}

/**
 * Сохраняет полный текст вакансии и признак «Вы откликнулись».
 * Возвращает false, если вакансия не найдена.
 */
export function updateVacancyFullText(
  id: string,
  fullText: string,
  responded: boolean,
): boolean {
  const result = getDb()
    .prepare(
      `UPDATE vacancies
       SET vacancy_full_text = ?, responded = ?
       WHERE source = 'hh' AND id = ?`,
    )
    .run(fullText, responded ? 1 : 0, id);

  return Number(result.changes) > 0;
}

/**
 * Вакансии «Не размечено» с собранным полным текстом, ещё не прошедшие
 * детальный ИИ-анализ (`ai_analyzed = 0`).
 * `vacancyIds` ограничивает выборку конкретными вакансиями; без аргумента
 * выбираются все подходящие.
 */
export function listVacanciesPendingAiAnalysis(
  vacancyIds?: readonly string[],
): VacancyAiAnalysisCandidate[] {
  const db = getDb();
  const conditions = [
    "source = 'hh'",
    'status IS NULL',
    'ai_analyzed = 0',
    'vacancy_full_text IS NOT NULL',
    "TRIM(vacancy_full_text) <> ''",
  ];
  const columns = 'id, name, company, vacancy_full_text';

  if (vacancyIds === undefined) {
    const rows = db
      .prepare(
        `SELECT ${columns}
         FROM vacancies
         WHERE ${conditions.join(' AND ')}
         ORDER BY id ASC`,
      )
      .all() as unknown as Array<{
      id: string;
      name: string;
      company: string | null;
      vacancy_full_text: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      company: row.company,
      fullText: row.vacancy_full_text,
    }));
  }

  const unique = normalizeIds(vacancyIds);

  if (unique.length === 0) {
    return [];
  }

  const result: VacancyAiAnalysisCandidate[] = [];

  for (const batch of chunk(unique, MAX_IDS_PER_QUERY)) {
    const placeholders = batch.map(() => '?').join(', ');
    const rows = db
      .prepare(
        `SELECT ${columns}
         FROM vacancies
         WHERE ${conditions.join(' AND ')}
           AND id IN (${placeholders})
         ORDER BY id ASC`,
      )
      .all(...batch) as unknown as Array<{
      id: string;
      name: string;
      company: string | null;
      vacancy_full_text: string;
    }>;

    for (const row of rows) {
      result.push({
        id: row.id,
        name: row.name,
        company: row.company,
        fullText: row.vacancy_full_text,
      });
    }
  }

  return result;
}

/**
 * Сохраняет результаты детального ИИ-анализа: процент, текст анализа и признак
 * `ai_analyzed = 1`. Обновление идёт одной транзакцией (пачка ≤ 500).
 * Возвращает число изменённых строк.
 */
export function applyVacancyAiAnalysis(results: readonly VacancyAiAnalysisResult[]): number {
  if (results.length === 0) {
    return 0;
  }

  const db = getDb();
  let changed = 0;

  db.exec('BEGIN');

  try {
    const update = db.prepare(
      `UPDATE vacancies
       SET ai_score = ?, ai_analysis = ?, ai_analyzed = 1
       WHERE source = 'hh' AND id = ?`,
    );

    for (const result of results) {
      const changedRows = update.run(result.score, result.analysis, result.id);
      changed += Number(changedRows.changes);
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return changed;
}

/**
 * Сохраняет вердикты ИИ: ставит `ai_filtered = 1` и причину.
 * Отклонённая вакансия дополнительно помечается «Отклонено» и просмотренной,
 * но только если пользователь ещё не выставил решение вручную (status = NULL).
 * Обновление идёт одной транзакцией (пачка ≤ 500). Возвращает число изменённых строк.
 */
export function applyVacancyAiVerdicts(verdicts: readonly VacancyAiVerdict[]): number {
  if (verdicts.length === 0) {
    return 0;
  }

  const db = getDb();
  let changed = 0;

  db.exec('BEGIN');

  try {
    const update = db.prepare(
      `UPDATE vacancies
       SET ai_filtered = 1,
           ai_reason_first = ?,
           status = CASE WHEN ? = 1 AND status IS NULL THEN 'rejected' ELSE status END,
           viewed = CASE WHEN ? = 1 THEN 1 ELSE viewed END
       WHERE source = 'hh' AND id = ?`,
    );

    for (const verdict of verdicts) {
      const flag = verdict.rejected ? 1 : 0;
      const result = update.run(verdict.reason, flag, flag, verdict.id);
      changed += Number(result.changes);
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return changed;
}

/**
 * Страница списка найденных вакансий: свежие сверху (`parsed_at DESC, id DESC`),
 * курсорная пагинация. Запрашивает `limit + 1` строк, чтобы определить наличие
 * следующей страницы.
 *
 * Возвращаются все вакансии источника hh; при `includeRejected === false`
 * вакансии со статусом `rejected` исключаются, при `unmarkedOnly === true`
 * остаются только вакансии без статуса, при заданном `status` — только вакансии
 * с этим статусом.
 * Если задан `vacancyIds`, выборка ограничивается этими id (вакансии резюме),
 * список передаётся в SQL как JSON-массив (функция `json_each`).
 * Если задан `minScore`, возвращаются только вакансии с `ai_score >= minScore`.
 */
export function listVacancies(params: VacancyListParams): VacancyListPage {
  const db = getDb();
  const limit = Math.trunc(params.limit);
  const cursor = params.cursor;
  const filters = ["source = 'hh'"];
  const filterValues: Array<string | number> = [];

  if (params.vacancyIds !== null) {
    filters.push('id IN (SELECT value FROM json_each(?))');
    filterValues.push(JSON.stringify(params.vacancyIds));
  }

  if (params.minScore !== undefined && params.minScore !== null) {
    filters.push('ai_score IS NOT NULL AND ai_score >= ?');
    filterValues.push(params.minScore);
  }

  if (params.includeRejected === false) {
    filters.push("(status IS NULL OR status <> 'rejected')");
  }

  if (params.unmarkedOnly === true) {
    filters.push('status IS NULL');
  }

  if (params.status !== undefined && params.status !== null) {
    filters.push('status = ?');
    filterValues.push(params.status);
  }

  const totalRow = db
    .prepare(`SELECT COUNT(*) AS total FROM vacancies WHERE ${filters.join(' AND ')}`)
    .get(...filterValues) as unknown as { total: number };

  const conditions = [...filters];
  const values = [...filterValues];

  if (cursor) {
    conditions.push('(parsed_at < ? OR (parsed_at = ? AND id < ?))');
    values.push(cursor.parsedAt, cursor.parsedAt, cursor.id);
  }

  values.push(limit + 1);

  const rows = db
    .prepare(
      `SELECT id, name, company, description, url, status, response_text, ai_reason_first, ai_score, ai_analysis, parsed_at
       FROM vacancies
       WHERE ${conditions.join(' AND ')}
       ORDER BY parsed_at DESC, id DESC
       LIMIT ?`,
    )
    .all(...values) as unknown as VacancyListRow[];

  const pageRows = rows.slice(0, limit);
  const lastRow = pageRows.at(-1);

  return {
    items: pageRows.map((row) => ({
      id: row.id,
      name: row.name,
      company: row.company,
      description: row.description,
      url: row.url,
      status: row.status,
      responseText: row.response_text,
      aiReason: row.ai_reason_first,
      aiScore: row.ai_score === null ? null : Number(row.ai_score),
      aiAnalysis: row.ai_analysis,
      parsedAt: row.parsed_at,
    })),
    total: Number(totalRow.total),
    nextCursor:
      rows.length > limit && lastRow ? { parsedAt: lastRow.parsed_at, id: lastRow.id } : null,
  };
}

/**
 * Сохраняет решение пользователя по вакансии hh: статус, признак просмотра
 * и (если передан) текст отклика. Возвращает false, если вакансия не найдена.
 */
export function updateVacancyReview(id: string, update: VacancyReviewUpdate): boolean {
  const result = getDb()
    .prepare(
      `UPDATE vacancies
       SET status = ?, viewed = ?, response_text = COALESCE(?, response_text)
       WHERE source = 'hh' AND id = ?`,
    )
    .run(update.status, update.viewed ? 1 : 0, update.responseText ?? null, id);

  return Number(result.changes) > 0;
}

/** Данные вакансии, необходимые для генерации отклика. */
export interface VacancyResponseContext {
  id: string;
  name: string;
  company: string | null;
  description: string | null;
  /** Полный текст вакансии; null — ещё не собран. */
  fullText: string | null;
}

/**
 * Читает контекст одной вакансии hh для генерации отклика.
 * Возвращает null, если вакансия не найдена.
 */
export function getVacancyResponseContext(id: string): VacancyResponseContext | null {
  const row = getDb()
    .prepare(
      `SELECT id, name, company, description, vacancy_full_text
       FROM vacancies
       WHERE source = 'hh' AND id = ?`,
    )
    .get(id) as unknown as
    | {
        id: string;
        name: string;
        company: string | null;
        description: string | null;
        vacancy_full_text: string | null;
      }
    | undefined;

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    company: row.company,
    description: row.description,
    fullText: row.vacancy_full_text,
  };
}
