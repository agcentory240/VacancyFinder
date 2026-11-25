// Чтение и запись языков резюме. SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';

/** Уровень владения языком: шкала CEFR или `NATIVE` (родной язык). */
export type ResumeLanguageLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | 'NATIVE';

export interface ResumeLanguage {
  id: number;
  resumeId: number;
  language: string;
  level: ResumeLanguageLevel;
}

interface ResumeLanguageRow {
  id: number;
  resume_id: number;
  language: string;
  level: ResumeLanguageLevel;
}

const LANGUAGE_COLUMNS = ['id', 'resume_id', 'language', 'level'].join(', ');

function toItem(row: ResumeLanguageRow): ResumeLanguage {
  return {
    id: Number(row.id),
    resumeId: Number(row.resume_id),
    language: row.language,
    level: row.level,
  };
}

export interface AddResumeLanguageInput {
  language: string;
  level: ResumeLanguageLevel;
}

/** Список языков резюме в порядке добавления. */
export function listResumeLanguages(resumeId: number): ResumeLanguage[] {
  const rows = getDb()
    .prepare(
      `SELECT ${LANGUAGE_COLUMNS} FROM resume_languages WHERE resume_id = ? ORDER BY id ASC`,
    )
    .all(resumeId) as unknown as ResumeLanguageRow[];

  return rows.map(toItem);
}

/**
 * Добавляет язык к резюме. Повторное добавление того же языка обновляет уровень
 * (уникальность `resume_id + language`), поэтому операция идемпотентна.
 */
export function addResumeLanguage(
  resumeId: number,
  input: AddResumeLanguageInput,
): ResumeLanguage {
  getDb()
    .prepare(
      `INSERT INTO resume_languages (resume_id, language, level)
       VALUES (?, ?, ?)
       ON CONFLICT (resume_id, language) DO UPDATE SET level = excluded.level`,
    )
    .run(resumeId, input.language, input.level);

  const row = getDb()
    .prepare(
      `SELECT ${LANGUAGE_COLUMNS} FROM resume_languages WHERE resume_id = ? AND language = ?`,
    )
    .get(resumeId, input.language) as unknown as ResumeLanguageRow;

  return toItem(row);
}

/** Удаляет один язык резюме. Возвращает false, если записи нет. */
export function removeResumeLanguage(resumeId: number, languageId: number): boolean {
  const result = getDb()
    .prepare('DELETE FROM resume_languages WHERE id = ? AND resume_id = ?')
    .run(languageId, resumeId);

  return Number(result.changes) > 0;
}

/** Удаляет все языки резюме. Возвращает число удалённых записей. */
export function removeAllResumeLanguages(resumeId: number): number {
  const result = getDb()
    .prepare('DELETE FROM resume_languages WHERE resume_id = ?')
    .run(resumeId);

  return Number(result.changes);
}

/** Полностью заменяет список языков резюме в одной транзакции. */
export function replaceResumeLanguages(
  resumeId: number,
  inputs: AddResumeLanguageInput[],
): ResumeLanguage[] {
  const db = getDb();

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM resume_languages WHERE resume_id = ?').run(resumeId);

    const insert = db.prepare(
      'INSERT INTO resume_languages (resume_id, language, level) VALUES (?, ?, ?)',
    );

    for (const input of inputs) {
      insert.run(resumeId, input.language, input.level);
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return listResumeLanguages(resumeId);
}
