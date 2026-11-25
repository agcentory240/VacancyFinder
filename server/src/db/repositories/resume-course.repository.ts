// Чтение и запись курсов резюме. SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';

export interface ResumeCourse {
  id: number;
  resumeId: number;
  /** Название курса/программы (обязательно). */
  name: string;
  /** Проводившая организация; null — не указана. */
  organization: string | null;
  /** Специализация; null — не указана. */
  specialty: string | null;
  /** Год окончания; null — не указан. */
  graduationYear: number | null;
}

interface ResumeCourseRow {
  id: number;
  resume_id: number;
  name: string;
  organization: string | null;
  specialty: string | null;
  graduation_year: number | null;
}

const COURSE_COLUMNS = [
  'id',
  'resume_id',
  'name',
  'organization',
  'specialty',
  'graduation_year',
].join(', ');

function toItem(row: ResumeCourseRow): ResumeCourse {
  return {
    id: Number(row.id),
    resumeId: Number(row.resume_id),
    name: row.name,
    organization: row.organization,
    specialty: row.specialty,
    graduationYear: row.graduation_year === null ? null : Number(row.graduation_year),
  };
}

export interface AddResumeCourseInput {
  name: string;
  organization?: string | null;
  specialty?: string | null;
  graduationYear?: number | null;
}

/** Список курсов резюме в порядке добавления. */
export function listResumeCourses(resumeId: number): ResumeCourse[] {
  const rows = getDb()
    .prepare(`SELECT ${COURSE_COLUMNS} FROM resume_courses WHERE resume_id = ? ORDER BY id ASC`)
    .all(resumeId) as unknown as ResumeCourseRow[];

  return rows.map(toItem);
}

/** Добавляет курс и возвращает сохранённую строку. */
export function addResumeCourse(resumeId: number, input: AddResumeCourseInput): ResumeCourse {
  const result = getDb()
    .prepare(
      `INSERT INTO resume_courses (resume_id, name, organization, specialty, graduation_year)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(
      resumeId,
      input.name,
      input.organization ?? null,
      input.specialty ?? null,
      input.graduationYear ?? null,
    );

  const id = Number(result.lastInsertRowid);
  const row = getDb()
    .prepare(`SELECT ${COURSE_COLUMNS} FROM resume_courses WHERE id = ?`)
    .get(id) as unknown as ResumeCourseRow;

  return toItem(row);
}

/** Удаляет один курс. Возвращает false, если записи нет. */
export function removeResumeCourse(resumeId: number, courseId: number): boolean {
  const result = getDb()
    .prepare('DELETE FROM resume_courses WHERE id = ? AND resume_id = ?')
    .run(courseId, resumeId);

  return Number(result.changes) > 0;
}

/** Удаляет все курсы резюме. Возвращает число удалённых записей. */
export function removeAllResumeCourses(resumeId: number): number {
  const result = getDb()
    .prepare('DELETE FROM resume_courses WHERE resume_id = ?')
    .run(resumeId);

  return Number(result.changes);
}

/** Полностью заменяет список курсов резюме в одной транзакции. */
export function replaceResumeCourses(
  resumeId: number,
  inputs: AddResumeCourseInput[],
): ResumeCourse[] {
  const db = getDb();

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM resume_courses WHERE resume_id = ?').run(resumeId);

    const insert = db.prepare(
      `INSERT INTO resume_courses (resume_id, name, organization, specialty, graduation_year)
       VALUES (?, ?, ?, ?, ?)`,
    );

    for (const input of inputs) {
      insert.run(
        resumeId,
        input.name,
        input.organization ?? null,
        input.specialty ?? null,
        input.graduationYear ?? null,
      );
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return listResumeCourses(resumeId);
}
