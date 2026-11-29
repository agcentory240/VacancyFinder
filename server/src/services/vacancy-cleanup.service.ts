// Очистка вакансий резюме: файлы артефактов, записи таблицы vacancies и задачи очереди.
// Долгая работа не выполняется — удаление синхронное, но блокируется, пока по резюме
// идёт парсинг (`running`), чтобы не удалить файлы из-под работающего парсера.
import { existsSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';

import { getResumeArtifactsDir } from '../../parsers/hh/login-hh.js';
import { deleteJobsByResume, hasRunningJobForResume } from '../db/repositories/job.repository.js';
import { deleteHhVacanciesByIds } from '../db/repositories/vacancy.repository.js';

/** Результат очистки: `running` — очистка запрещена, идёт парсинг по резюме. */
export type VacancyCleanupOutcome =
  | { status: 'running' }
  | {
      status: 'ok';
      /** Сколько JSON-файлов вакансий удалено. */
      removedFiles: number;
      /** Сколько записей `vacancies` удалено. */
      removedVacancies: number;
      /** Сколько задач очереди резюме удалено. */
      removedJobs: number;
    };

/** Рекурсивно собирает пути всех JSON-файлов вакансий в каталоге. */
function collectVacancyJsonFiles(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }

  const files: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...collectVacancyJsonFiles(fullPath));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith('.json')) {
      files.push(fullPath);
    }
  }

  return files;
}

/**
 * Удаляет вакансии резюме: файлы `resume/<id>/vacancies`, записи таблицы `vacancies`
 * по id из имён этих файлов и задачи очереди по резюме.
 * Если по резюме выполняется задача (`running`) — ничего не удаляет.
 */
export function cleanupResumeVacancies(resumeId: number): VacancyCleanupOutcome {
  if (hasRunningJobForResume(resumeId)) {
    return { status: 'running' };
  }

  const vacanciesDir = path.join(getResumeArtifactsDir(resumeId), 'vacancies');
  const files = collectVacancyJsonFiles(vacanciesDir);
  const vacancyIds = files.map((file) => path.basename(file, '.json'));

  const removedVacancies = deleteHhVacanciesByIds(vacancyIds);
  const removedJobs = deleteJobsByResume(resumeId);

  rmSync(vacanciesDir, { recursive: true, force: true });

  return { status: 'ok', removedFiles: files.length, removedVacancies, removedJobs };
}
