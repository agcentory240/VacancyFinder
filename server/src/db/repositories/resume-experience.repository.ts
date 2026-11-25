// Чтение и запись опыта работы резюме. SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';

export interface ResumeExperience {
  id: number;
  resumeId: number;
  /** Порядковый номер позиции (обязательно, целое ≥ 1). Сортировка списка — по нему. */
  position: number;
  /** Компания (обязательно). */
  company: string;
  /** Должность или профессия (обязательно). */
  title: string;
  /** Месяц начала работы 1..12 (обязательно). */
  startMonth: number;
  /** Год начала работы (обязательно). */
  startYear: number;
  /** Месяц окончания 1..12; null — не указан или работа продолжается. */
  endMonth: number | null;
  /** Год окончания; null — не указан или работа продолжается. */
  endYear: number | null;
  /** Обязанности (обязательно). */
  responsibilities: string;
  /** Достижения; null — не указаны. */
  achievements: string | null;
  /**
   * Дополнительная информация для генерации сопроводительных писем.
   * null — не заполнено; в интерфейсе резюме не выводится.
   */
  aiDescription: string | null;
  /** Использованный стек; null — не указан. */
  stack: string | null;
}

interface ResumeExperienceRow {
  id: number;
  resume_id: number;
  position: number;
  company: string;
  title: string;
  start_month: number;
  start_year: number;
  end_month: number | null;
  end_year: number | null;
  responsibilities: string;
  achievements: string | null;
  ai_description: string | null;
  stack: string | null;
}

const EXPERIENCE_COLUMNS = [
  'id',
  'resume_id',
  'position',
  'company',
  'title',
  'start_month',
  'start_year',
  'end_month',
  'end_year',
  'responsibilities',
  'achievements',
  'ai_description',
  'stack',
].join(', ');

function toNullableNumber(value: number | null): number | null {
  return value === null ? null : Number(value);
}

function toItem(row: ResumeExperienceRow): ResumeExperience {
  return {
    id: Number(row.id),
    resumeId: Number(row.resume_id),
    position: Number(row.position),
    company: row.company,
    title: row.title,
    startMonth: Number(row.start_month),
    startYear: Number(row.start_year),
    endMonth: toNullableNumber(row.end_month),
    endYear: toNullableNumber(row.end_year),
    responsibilities: row.responsibilities,
    achievements: row.achievements,
    aiDescription: row.ai_description,
    stack: row.stack,
  };
}

export interface AddResumeExperienceInput {
  position: number;
  company: string;
  title: string;
  startMonth: number;
  startYear: number;
  responsibilities: string;
  endMonth?: number | null;
  endYear?: number | null;
  achievements?: string | null;
  aiDescription?: string | null;
  stack?: string | null;
}

/** Список опыта резюме: всегда отсортирован по позиции, затем по id. */
export function listResumeExperiences(resumeId: number): ResumeExperience[] {
  const rows = getDb()
    .prepare(
      `SELECT ${EXPERIENCE_COLUMNS} FROM resume_experiences WHERE resume_id = ? ORDER BY position ASC, id ASC`,
    )
    .all(resumeId) as unknown as ResumeExperienceRow[];

  return rows.map(toItem);
}

/** Добавляет запись об опыте и возвращает сохранённую строку. */
export function addResumeExperience(
  resumeId: number,
  input: AddResumeExperienceInput,
): ResumeExperience {
  const result = getDb()
    .prepare(
      `INSERT INTO resume_experiences
         (resume_id, position, company, title, start_month, start_year, end_month, end_year,
          responsibilities, achievements, ai_description, stack)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      resumeId,
      input.position,
      input.company,
      input.title,
      input.startMonth,
      input.startYear,
      input.endMonth ?? null,
      input.endYear ?? null,
      input.responsibilities,
      input.achievements ?? null,
      input.aiDescription ?? null,
      input.stack ?? null,
    );

  const id = Number(result.lastInsertRowid);
  const row = getDb()
    .prepare(`SELECT ${EXPERIENCE_COLUMNS} FROM resume_experiences WHERE id = ?`)
    .get(id) as unknown as ResumeExperienceRow;

  return toItem(row);
}

/** Удаляет одну запись об опыте. Возвращает false, если записи нет. */
export function removeResumeExperience(resumeId: number, experienceId: number): boolean {
  const result = getDb()
    .prepare('DELETE FROM resume_experiences WHERE id = ? AND resume_id = ?')
    .run(experienceId, resumeId);

  return Number(result.changes) > 0;
}

/** Удаляет весь опыт резюме. Возвращает число удалённых записей. */
export function removeAllResumeExperiences(resumeId: number): number {
  const result = getDb()
    .prepare('DELETE FROM resume_experiences WHERE resume_id = ?')
    .run(resumeId);

  return Number(result.changes);
}

/** Полностью заменяет список опыта резюме в одной транзакции. */
export function replaceResumeExperiences(
  resumeId: number,
  inputs: AddResumeExperienceInput[],
): ResumeExperience[] {
  const db = getDb();

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM resume_experiences WHERE resume_id = ?').run(resumeId);

    const insert = db.prepare(
      `INSERT INTO resume_experiences
         (resume_id, position, company, title, start_month, start_year, end_month, end_year,
          responsibilities, achievements, ai_description, stack)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const input of inputs) {
      insert.run(
        resumeId,
        input.position,
        input.company,
        input.title,
        input.startMonth,
        input.startYear,
        input.endMonth ?? null,
        input.endYear ?? null,
        input.responsibilities,
        input.achievements ?? null,
        input.aiDescription ?? null,
        input.stack ?? null,
      );
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return listResumeExperiences(resumeId);
}
