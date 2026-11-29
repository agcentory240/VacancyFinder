// Чтение и запись стоп-слов резюме. SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';

export interface ResumeStopWord {
  id: number;
  resumeId: number;
  /** Стоп-слово: вакансии с ним в названии признаются негодными. */
  word: string;
}

interface ResumeStopWordRow {
  id: number;
  resume_id: number;
  word: string;
}

const WORD_COLUMNS = ['id', 'resume_id', 'word'].join(', ');

function toItem(row: ResumeStopWordRow): ResumeStopWord {
  return {
    id: Number(row.id),
    resumeId: Number(row.resume_id),
    word: row.word,
  };
}

export interface AddResumeStopWordInput {
  word: string;
}

/** Список стоп-слов резюме в порядке добавления. */
export function listResumeStopWords(resumeId: number): ResumeStopWord[] {
  const rows = getDb()
    .prepare(
      `SELECT ${WORD_COLUMNS} FROM resume_stop_words WHERE resume_id = ? ORDER BY id ASC`,
    )
    .all(resumeId) as unknown as ResumeStopWordRow[];

  return rows.map(toItem);
}

/**
 * Добавляет стоп-слово к резюме. Повторное добавление того же слова
 * (уникальность `resume_id + word`) не создаёт дубликат и возвращает
 * существующую запись.
 */
export function addResumeStopWord(resumeId: number, input: AddResumeStopWordInput): ResumeStopWord {
  getDb()
    .prepare(
      `INSERT INTO resume_stop_words (resume_id, word)
       VALUES (?, ?)
       ON CONFLICT (resume_id, word) DO NOTHING`,
    )
    .run(resumeId, input.word);

  const row = getDb()
    .prepare(
      `SELECT ${WORD_COLUMNS} FROM resume_stop_words WHERE resume_id = ? AND word = ?`,
    )
    .get(resumeId, input.word) as unknown as ResumeStopWordRow;

  return toItem(row);
}

/** Удаляет одно стоп-слово. Возвращает false, если записи нет. */
export function removeResumeStopWord(resumeId: number, wordId: number): boolean {
  const result = getDb()
    .prepare('DELETE FROM resume_stop_words WHERE id = ? AND resume_id = ?')
    .run(wordId, resumeId);

  return Number(result.changes) > 0;
}

/** Удаляет все стоп-слова резюме. Возвращает число удалённых записей. */
export function removeAllResumeStopWords(resumeId: number): number {
  const result = getDb().prepare('DELETE FROM resume_stop_words WHERE resume_id = ?').run(resumeId);

  return Number(result.changes);
}

/** Полностью заменяет список стоп-слов резюме в одной транзакции. */
export function replaceResumeStopWords(
  resumeId: number,
  inputs: AddResumeStopWordInput[],
): ResumeStopWord[] {
  const db = getDb();

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM resume_stop_words WHERE resume_id = ?').run(resumeId);

    const insert = db.prepare('INSERT INTO resume_stop_words (resume_id, word) VALUES (?, ?)');

    for (const input of inputs) {
      insert.run(resumeId, input.word);
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return listResumeStopWords(resumeId);
}
