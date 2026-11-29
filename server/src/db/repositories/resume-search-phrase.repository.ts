// Чтение и запись поисковых фраз резюме. SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';

export interface ResumeSearchPhrase {
  id: number;
  resumeId: number;
  /** Поисковая фраза для hh.ru (обязательно, уникальна в рамках резюме). */
  phrase: string;
}

interface ResumeSearchPhraseRow {
  id: number;
  resume_id: number;
  phrase: string;
}

const PHRASE_COLUMNS = ['id', 'resume_id', 'phrase'].join(', ');

function toItem(row: ResumeSearchPhraseRow): ResumeSearchPhrase {
  return {
    id: Number(row.id),
    resumeId: Number(row.resume_id),
    phrase: row.phrase,
  };
}

export interface AddResumeSearchPhraseInput {
  phrase: string;
}

/** Список поисковых фраз резюме в порядке добавления. */
export function listResumeSearchPhrases(resumeId: number): ResumeSearchPhrase[] {
  const rows = getDb()
    .prepare(
      `SELECT ${PHRASE_COLUMNS} FROM resume_search_phrases
       WHERE resume_id = ? ORDER BY id ASC`,
    )
    .all(resumeId) as unknown as ResumeSearchPhraseRow[];

  return rows.map(toItem);
}

/**
 * Пакетно читает фразы нескольких резюме одним запросом (без N+1).
 * Возвращает карту `resume_id → фразы в порядке добавления`; резюме без фраз в карту не попадают.
 */
export function listPhrasesByResumeIds(resumeIds: number[]): Map<number, string[]> {
  const uniqueIds = [...new Set(resumeIds)];

  if (uniqueIds.length === 0) {
    return new Map();
  }

  const placeholders = uniqueIds.map(() => '?').join(', ');
  const rows = getDb()
    .prepare(
      `SELECT resume_id, phrase FROM resume_search_phrases
       WHERE resume_id IN (${placeholders}) ORDER BY resume_id ASC, id ASC`,
    )
    .all(...uniqueIds) as unknown as Array<{ resume_id: number; phrase: string }>;

  const result = new Map<number, string[]>();

  for (const row of rows) {
    const id = Number(row.resume_id);
    const list = result.get(id);

    if (list) {
      list.push(row.phrase);
    } else {
      result.set(id, [row.phrase]);
    }
  }

  return result;
}

/**
 * Добавляет поисковую фразу к резюме. Повторное добавление той же фразы
 * (уникальность `resume_id + phrase`) не создаёт дубликат и возвращает
 * существующую запись.
 */
export function addResumeSearchPhrase(
  resumeId: number,
  input: AddResumeSearchPhraseInput,
): ResumeSearchPhrase {
  getDb()
    .prepare(
      `INSERT INTO resume_search_phrases (resume_id, phrase)
       VALUES (?, ?)
       ON CONFLICT (resume_id, phrase) DO NOTHING`,
    )
    .run(resumeId, input.phrase);

  const row = getDb()
    .prepare(
      `SELECT ${PHRASE_COLUMNS} FROM resume_search_phrases
       WHERE resume_id = ? AND phrase = ?`,
    )
    .get(resumeId, input.phrase) as unknown as ResumeSearchPhraseRow;

  return toItem(row);
}

/** Удаляет одну поисковую фразу. Возвращает false, если записи нет. */
export function removeResumeSearchPhrase(resumeId: number, phraseId: number): boolean {
  const result = getDb()
    .prepare('DELETE FROM resume_search_phrases WHERE id = ? AND resume_id = ?')
    .run(phraseId, resumeId);

  return Number(result.changes) > 0;
}

/** Удаляет все поисковые фразы резюме. Возвращает число удалённых записей. */
export function removeAllResumeSearchPhrases(resumeId: number): number {
  const result = getDb()
    .prepare('DELETE FROM resume_search_phrases WHERE resume_id = ?')
    .run(resumeId);

  return Number(result.changes);
}

/** Полностью заменяет список поисковых фраз резюме в одной транзакции. */
export function replaceResumeSearchPhrases(
  resumeId: number,
  inputs: AddResumeSearchPhraseInput[],
): ResumeSearchPhrase[] {
  const db = getDb();

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM resume_search_phrases WHERE resume_id = ?').run(resumeId);

    const insert = db.prepare(
      'INSERT INTO resume_search_phrases (resume_id, phrase) VALUES (?, ?)',
    );

    for (const input of inputs) {
      insert.run(resumeId, input.phrase);
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return listResumeSearchPhrases(resumeId);
}
