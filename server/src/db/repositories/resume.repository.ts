// Чтение резюме. SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';

export interface ResumeListItem {
  id: number;
  name: string;
  archive: boolean;
}

interface ResumeRow {
  id: number;
  name: string;
  archive: number;
}

function toListItem(row: ResumeRow): ResumeListItem {
  return {
    id: Number(row.id),
    name: row.name,
    archive: Number(row.archive) === 1,
  };
}

export interface ListResumesOptions {
  /** true — вернуть активные и архивные; false/не задано — только активные. */
  withArchive?: boolean;
}

export function listResumes(options: ListResumesOptions = {}): ResumeListItem[] {
  const sql = options.withArchive
    ? 'SELECT id, name, archive FROM resume ORDER BY id DESC'
    : 'SELECT id, name, archive FROM resume WHERE archive = 0 ORDER BY id DESC';

  const rows = getDb().prepare(sql).all() as unknown as ResumeRow[];

  return rows.map(toListItem);
}

/** Возвращает резюме по ID или null, если записи нет. */
export function getResumeById(id: number): ResumeListItem | null {
  const row = getDb()
    .prepare('SELECT id, name, archive FROM resume WHERE id = ?')
    .get(id) as unknown as ResumeRow | undefined;

  return row ? toListItem(row) : null;
}

/** Создаёт резюме и возвращает сохранённую запись. */
export function createResume(name: string): ResumeListItem {
  const result = getDb().prepare('INSERT INTO resume (name) VALUES (?)').run(name);
  const id = Number(result.lastInsertRowid);

  const row = getDb()
    .prepare('SELECT id, name, archive FROM resume WHERE id = ?')
    .get(id) as unknown as ResumeRow;

  return toListItem(row);
}

/** Обновляет название резюме. Возвращает null, если записи нет. */
export function updateResumeName(id: number, name: string): ResumeListItem | null {
  const result = getDb().prepare('UPDATE resume SET name = ? WHERE id = ?').run(name, id);

  if (result.changes === 0) {
    return null;
  }

  return getResumeById(id);
}

/** Переводит резюме в архив или возвращает из него. Возвращает null, если записи нет. */
export function setResumeArchive(id: number, archive: boolean): ResumeListItem | null {
  const result = getDb()
    .prepare('UPDATE resume SET archive = ? WHERE id = ?')
    .run(archive ? 1 : 0, id);

  if (result.changes === 0) {
    return null;
  }

  return getResumeById(id);
}
