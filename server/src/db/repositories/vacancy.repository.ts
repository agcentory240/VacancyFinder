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

/** Результат upsert: сколько строк добавлено и сколько обновлено. */
export interface VacancyUpsertResult {
  inserted: number;
  updated: number;
}

interface VacancyAiCandidateRow {
  id: string;
  name: string;
  company: string | null;
  description: string | null;
  vacancy_full_text: string | null;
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
  let inserted = 0;

  db.exec('BEGIN');

  try {
    const upsert = db.prepare(
      `INSERT INTO vacancies (id, source, name, company, description, vacancy_full_text, url)
       VALUES (?, 'hh', ?, ?, ?, '', ?)
       ON CONFLICT (id) DO UPDATE SET
         name = excluded.name,
         company = COALESCE(excluded.company, vacancies.company),
         description = COALESCE(excluded.description, vacancies.description),
         url = COALESCE(excluded.url, vacancies.url)`,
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

        upsert.run(entry.id, entry.name, entry.company, entry.description, entry.url);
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
