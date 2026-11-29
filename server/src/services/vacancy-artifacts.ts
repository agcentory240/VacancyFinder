// Связь «резюме ↔ вакансия» через JSON-артефакты профиля.
// Таблица vacancies не содержит resume_id, поэтому id вакансий резюме собираются
// из каталога `resume/<resume_id>/vacancies`: имя файла равно id вакансии.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { getResumeArtifactsDir } from '../../parsers/hh/login-hh.js';

/** Рекурсивно собирает id вакансий из JSON-артефактов в каталоге. */
export function collectVacancyIds(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }

  const ids: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      ids.push(...collectVacancyIds(fullPath));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith('.json')) {
      ids.push(path.basename(entry.name, '.json'));
    }
  }

  return ids;
}

/** id вакансий, найденных для резюме (связь через JSON-артефакты). */
export function listResumeVacancyIds(resumeId: number): string[] {
  return collectVacancyIds(path.join(getResumeArtifactsDir(resumeId), 'vacancies'));
}
