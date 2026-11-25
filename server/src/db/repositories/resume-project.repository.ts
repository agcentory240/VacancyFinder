// Чтение и запись проектов резюме. SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';

export interface ResumeProject {
  id: number;
  resumeId: number;
  /** Название проекта (обязательно). */
  name: string;
  /** Ссылка на проект или репозиторий; null — не указана. */
  url: string | null;
  /** Описание проекта (обязательно). */
  description: string;
  /** Использованный стек; null — не указан. */
  stack: string | null;
  /** Роль в проекте; null — не указана. */
  role: string | null;
  /**
   * Расширенное описание для генерации сопроводительных писем (README, инструкции).
   * null — не заполнено; в интерфейсе резюме не выводится.
   */
  aiDescription: string | null;
}

interface ResumeProjectRow {
  id: number;
  resume_id: number;
  name: string;
  url: string | null;
  description: string;
  stack: string | null;
  role: string | null;
  ai_description: string | null;
}

const PROJECT_COLUMNS = [
  'id',
  'resume_id',
  'name',
  'url',
  'description',
  'stack',
  'role',
  'ai_description',
].join(', ');

function toItem(row: ResumeProjectRow): ResumeProject {
  return {
    id: Number(row.id),
    resumeId: Number(row.resume_id),
    name: row.name,
    url: row.url,
    description: row.description,
    stack: row.stack,
    role: row.role,
    aiDescription: row.ai_description,
  };
}

export interface AddResumeProjectInput {
  name: string;
  description: string;
  url?: string | null;
  stack?: string | null;
  role?: string | null;
  aiDescription?: string | null;
}

/** Список проектов резюме в порядке добавления. */
export function listResumeProjects(resumeId: number): ResumeProject[] {
  const rows = getDb()
    .prepare(`SELECT ${PROJECT_COLUMNS} FROM resume_projects WHERE resume_id = ? ORDER BY id ASC`)
    .all(resumeId) as unknown as ResumeProjectRow[];

  return rows.map(toItem);
}

/** Добавляет проект и возвращает сохранённую строку. */
export function addResumeProject(
  resumeId: number,
  input: AddResumeProjectInput,
): ResumeProject {
  const result = getDb()
    .prepare(
      `INSERT INTO resume_projects (resume_id, name, url, description, stack, role, ai_description)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      resumeId,
      input.name,
      input.url ?? null,
      input.description,
      input.stack ?? null,
      input.role ?? null,
      input.aiDescription ?? null,
    );

  const id = Number(result.lastInsertRowid);
  const row = getDb()
    .prepare(`SELECT ${PROJECT_COLUMNS} FROM resume_projects WHERE id = ?`)
    .get(id) as unknown as ResumeProjectRow;

  return toItem(row);
}

/** Удаляет один проект. Возвращает false, если записи нет. */
export function removeResumeProject(resumeId: number, projectId: number): boolean {
  const result = getDb()
    .prepare('DELETE FROM resume_projects WHERE id = ? AND resume_id = ?')
    .run(projectId, resumeId);

  return Number(result.changes) > 0;
}

/** Удаляет все проекты резюме. Возвращает число удалённых записей. */
export function removeAllResumeProjects(resumeId: number): number {
  const result = getDb()
    .prepare('DELETE FROM resume_projects WHERE resume_id = ?')
    .run(resumeId);

  return Number(result.changes);
}

/** Полностью заменяет список проектов резюме в одной транзакции. */
export function replaceResumeProjects(
  resumeId: number,
  inputs: AddResumeProjectInput[],
): ResumeProject[] {
  const db = getDb();

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM resume_projects WHERE resume_id = ?').run(resumeId);

    const insert = db.prepare(
      `INSERT INTO resume_projects (resume_id, name, url, description, stack, role, ai_description)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const input of inputs) {
      insert.run(
        resumeId,
        input.name,
        input.url ?? null,
        input.description,
        input.stack ?? null,
        input.role ?? null,
        input.aiDescription ?? null,
      );
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return listResumeProjects(resumeId);
}
