// Чтение и запись образования резюме. SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';

/** Уровень образования. */
export type ResumeEducationLevel =
  | 'SECONDARY'
  | 'SECONDARY_SPECIAL'
  | 'INCOMPLETE_HIGHER'
  | 'HIGHER'
  | 'BACHELOR'
  | 'MASTER';

export interface ResumeEducation {
  id: number;
  resumeId: number;
  /** Название учебного заведения. */
  name: string;
  /** Специальность. */
  specialty: string;
  level: ResumeEducationLevel;
  /** Год окончания; null — не указан. */
  graduationYear: number | null;
}

interface ResumeEducationRow {
  id: number;
  resume_id: number;
  name: string;
  specialty: string;
  level: ResumeEducationLevel;
  graduation_year: number | null;
}

const EDUCATION_COLUMNS = [
  'id',
  'resume_id',
  'name',
  'specialty',
  'level',
  'graduation_year',
].join(', ');

function toItem(row: ResumeEducationRow): ResumeEducation {
  return {
    id: Number(row.id),
    resumeId: Number(row.resume_id),
    name: row.name,
    specialty: row.specialty,
    level: row.level,
    graduationYear: row.graduation_year === null ? null : Number(row.graduation_year),
  };
}

export interface AddResumeEducationInput {
  name: string;
  specialty: string;
  level: ResumeEducationLevel;
  graduationYear?: number | null;
}

/** Список образования резюме в порядке добавления. */
export function listResumeEducations(resumeId: number): ResumeEducation[] {
  const rows = getDb()
    .prepare(
      `SELECT ${EDUCATION_COLUMNS} FROM resume_educations WHERE resume_id = ? ORDER BY id ASC`,
    )
    .all(resumeId) as unknown as ResumeEducationRow[];

  return rows.map(toItem);
}

/** Добавляет запись об образовании и возвращает сохранённую строку. */
export function addResumeEducation(
  resumeId: number,
  input: AddResumeEducationInput,
): ResumeEducation {
  const result = getDb()
    .prepare(
      `INSERT INTO resume_educations (resume_id, name, specialty, level, graduation_year)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(resumeId, input.name, input.specialty, input.level, input.graduationYear ?? null);

  const id = Number(result.lastInsertRowid);
  const row = getDb()
    .prepare(`SELECT ${EDUCATION_COLUMNS} FROM resume_educations WHERE id = ?`)
    .get(id) as unknown as ResumeEducationRow;

  return toItem(row);
}

/** Удаляет одну запись об образовании. Возвращает false, если записи нет. */
export function removeResumeEducation(resumeId: number, educationId: number): boolean {
  const result = getDb()
    .prepare('DELETE FROM resume_educations WHERE id = ? AND resume_id = ?')
    .run(educationId, resumeId);

  return Number(result.changes) > 0;
}

/** Удаляет всё образование резюме. Возвращает число удалённых записей. */
export function removeAllResumeEducations(resumeId: number): number {
  const result = getDb()
    .prepare('DELETE FROM resume_educations WHERE resume_id = ?')
    .run(resumeId);

  return Number(result.changes);
}

/** Полностью заменяет список образования резюме в одной транзакции. */
export function replaceResumeEducations(
  resumeId: number,
  inputs: AddResumeEducationInput[],
): ResumeEducation[] {
  const db = getDb();

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM resume_educations WHERE resume_id = ?').run(resumeId);

    const insert = db.prepare(
      `INSERT INTO resume_educations (resume_id, name, specialty, level, graduation_year)
       VALUES (?, ?, ?, ?, ?)`,
    );

    for (const input of inputs) {
      insert.run(resumeId, input.name, input.specialty, input.level, input.graduationYear ?? null);
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return listResumeEducations(resumeId);
}
