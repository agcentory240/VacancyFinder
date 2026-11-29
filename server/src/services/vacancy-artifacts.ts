// Связь «резюме ↔ вакансия» через JSON-артефакты профиля.
// Таблица vacancies не содержит resume_id, поэтому id вакансий резюме собираются
// из каталога `resume/<resume_id>/vacancies`: имя файла равно id вакансии.
import { existsSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';

import { getResumeArtifactsDir, getResumeArtifactsRoot } from '../../parsers/hh/login-hh.js';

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

/**
 * Удаляет JSON-артефакты одной вакансии во всех профилях резюме:
 * `resume/<resume_id>/vacancies/hh.ru/<vacancy_id>.json`.
 * Возвращает число удалённых файлов.
 */
export function deleteVacancyArtifacts(vacancyId: string): number {
  const id = vacancyId.trim();

  if (id === '') {
    return 0;
  }

  const root = getResumeArtifactsRoot();

  if (!existsSync(root)) {
    return 0;
  }

  let removed = 0;

  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }

    const file = path.join(root, entry.name, 'vacancies', 'hh.ru', `${id}.json`);

    if (existsSync(file)) {
      rmSync(file, { force: true });
      removed++;
    }
  }

  return removed;
}
