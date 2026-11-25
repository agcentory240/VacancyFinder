// Чтение и запись навыков резюме. SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';

export interface ResumeSkill {
  id: number;
  resumeId: number;
  /** Название навыка (обязательно). */
  name: string;
}

interface ResumeSkillRow {
  id: number;
  resume_id: number;
  name: string;
}

const SKILL_COLUMNS = ['id', 'resume_id', 'name'].join(', ');

function toItem(row: ResumeSkillRow): ResumeSkill {
  return {
    id: Number(row.id),
    resumeId: Number(row.resume_id),
    name: row.name,
  };
}

export interface AddResumeSkillInput {
  name: string;
}

/** Список навыков резюме в порядке добавления. */
export function listResumeSkills(resumeId: number): ResumeSkill[] {
  const rows = getDb()
    .prepare(`SELECT ${SKILL_COLUMNS} FROM resume_skills WHERE resume_id = ? ORDER BY id ASC`)
    .all(resumeId) as unknown as ResumeSkillRow[];

  return rows.map(toItem);
}

/**
 * Добавляет навык к резюме. Повторное добавление того же названия
 * (уникальность `resume_id + name`) не создаёт дубликат и возвращает
 * существующую запись.
 */
export function addResumeSkill(resumeId: number, input: AddResumeSkillInput): ResumeSkill {
  getDb()
    .prepare(
      `INSERT INTO resume_skills (resume_id, name)
       VALUES (?, ?)
       ON CONFLICT (resume_id, name) DO NOTHING`,
    )
    .run(resumeId, input.name);

  const row = getDb()
    .prepare(
      `SELECT ${SKILL_COLUMNS} FROM resume_skills WHERE resume_id = ? AND name = ?`,
    )
    .get(resumeId, input.name) as unknown as ResumeSkillRow;

  return toItem(row);
}

/** Удаляет один навык. Возвращает false, если записи нет. */
export function removeResumeSkill(resumeId: number, skillId: number): boolean {
  const result = getDb()
    .prepare('DELETE FROM resume_skills WHERE id = ? AND resume_id = ?')
    .run(skillId, resumeId);

  return Number(result.changes) > 0;
}

/** Удаляет все навыки резюме. Возвращает число удалённых записей. */
export function removeAllResumeSkills(resumeId: number): number {
  const result = getDb()
    .prepare('DELETE FROM resume_skills WHERE resume_id = ?')
    .run(resumeId);

  return Number(result.changes);
}

/** Полностью заменяет список навыков резюме в одной транзакции. */
export function replaceResumeSkills(
  resumeId: number,
  inputs: AddResumeSkillInput[],
): ResumeSkill[] {
  const db = getDb();

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM resume_skills WHERE resume_id = ?').run(resumeId);

    const insert = db.prepare('INSERT INTO resume_skills (resume_id, name) VALUES (?, ?)');

    for (const input of inputs) {
      insert.run(resumeId, input.name);
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return listResumeSkills(resumeId);
}
