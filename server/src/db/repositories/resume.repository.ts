// Чтение резюме. SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';

export interface ResumeListItem {
  id: number;
  name: string;
  archive: boolean;
}

export function listResumes(): ResumeListItem[] {
  const rows = getDb().prepare('SELECT id, name, archive FROM resume ORDER BY id DESC').all() as Array<{
    id: number;
    name: string;
    archive: number;
  }>;

  return rows.map((row) => ({
    id: Number(row.id),
    name: row.name,
    archive: Number(row.archive) === 1,
  }));
}
