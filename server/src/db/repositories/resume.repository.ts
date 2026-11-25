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

export function listResumes(): ResumeListItem[] {
  const rows = getDb()
    .prepare('SELECT id, name, archive FROM resume ORDER BY id DESC')
    .all() as unknown as ResumeRow[];

  return rows.map(toListItem);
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
