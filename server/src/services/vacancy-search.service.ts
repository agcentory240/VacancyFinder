// Сбор вакансий hh.ru по настройкам резюме.
// Запускается только планировщиком очереди (server/src/jobs/scheduler.ts),
// HTTP-роутов у этого сценария нет.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import {
  closeHhBrowser,
  getHhContext,
  getResumeArtifactsDir,
} from '../../parsers/hh/login-hh.js';
import { parseSerpPage, type ParsedVacancy } from '../../parsers/hh/vacancy-search.js';
import {
  finishJob,
  getJobById,
  updateJobProgress,
  updateJobStats,
} from '../db/repositories/job.repository.js';
import { getResumeById } from '../db/repositories/resume.repository.js';

/** Предел глубины выдачи на одну фразу (hh.ru отдаёт ограниченное число страниц). */
const MAX_PAGES = 20;

/** Пауза между запросами к hh.ru в мс; по умолчанию 1000. */
function requestDelayMs(): number {
  const raw = Number(process.env.HH_REQUEST_DELAY_MS);

  return Number.isInteger(raw) && raw >= 0 ? raw : 1000;
}

/** Headless-режим браузера; `PARSER_HEADLESS=false` открывает окно. */
function isHeadless(): boolean {
  return (process.env.PARSER_HEADLESS ?? 'true').trim().toLowerCase() !== 'false';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Собирает URL выдачи: подставляет `search_period`, фразу в `text` и номер страницы.
 * hh.ru нумерует страницы с нуля, поэтому внутренний номер 1 → `page=0`.
 */
function buildSearchUrl(
  base: string,
  period: number | null,
  phrase: string,
  pageNumber: number,
): string {
  const url = new URL(base);

  if (period !== null) {
    url.searchParams.set('search_period', String(period));
  }

  url.searchParams.set('text', phrase);
  url.searchParams.set('page', String(pageNumber - 1));

  return url.toString();
}

/**
 * Сохраняет карточку вакансии в `resume/<resume_id>/vacancies/hh.ru/<vacancy_id>.json`.
 * Поле `vacancy_full_text` пока пустое — заполняется отдельным проходом.
 */
function saveVacancy(resumeId: number, vacancy: ParsedVacancy): void {
  const dir = path.join(getResumeArtifactsDir(resumeId), 'vacancies', 'hh.ru');
  mkdirSync(dir, { recursive: true });

  const payload = {
    id: vacancy.id,
    url: vacancy.url,
    name: vacancy.name,
    company: vacancy.company,
    description: vacancy.description,
    vacancy_full_text: '',
  };

  writeFileSync(path.join(dir, `${vacancy.id}.json`), JSON.stringify(payload, null, 2), 'utf8');
}

/**
 * Выполняет задачу `vacancy_search`: перебирает поисковые фразы резюме,
 * листает выдачу до 404/пустой страницы и сохраняет вакансии в JSON-файлы.
 * Статус задачи уже выставлен в `running` планировщиком.
 */
export async function runVacancySearch(jobId: number): Promise<void> {
  const job = getJobById(jobId);

  if (!job || job.type !== 'vacancy_search' || job.status !== 'running') {
    return;
  }

  if (job.resumeId === null) {
    finishJob(jobId, 'failed', 'У задачи не указано резюме');
    return;
  }

  const resumeId = job.resumeId;
  const resume = getResumeById(resumeId);

  if (!resume) {
    finishJob(jobId, 'failed', 'Резюме не найдено');
    return;
  }

  const baseQuery = resume.hhSearchQuery?.trim() ?? '';

  if (!baseQuery) {
    finishJob(jobId, 'failed', 'У резюме не настроен hh_search_query');
    return;
  }

  const phrases = resume.searchPhrases;

  if (phrases.length === 0) {
    finishJob(jobId, 'failed', 'У резюме нет поисковых фраз');
    return;
  }

  const stats = {
    requests: 0,
    pages: 0,
    inserted: 0,
    updated: 0,
    skipped: 0,
    errors: 0,
  };
  const delay = requestDelayMs();

  try {
    const context = await getHhContext(resumeId, { headless: isHeadless() });
    const page = context.pages()[0] ?? (await context.newPage());

    for (let index = 0; index < phrases.length; index++) {
      const phrase = phrases[index];

      if (phrase === undefined) {
        continue;
      }

      let pageNumber = 1;
      let processed = 0;

      updateJobProgress(jobId, { currentPhrase: phrase, totalPages: null, processedPages: 0 });

      while (pageNumber <= MAX_PAGES) {
        const url = buildSearchUrl(baseQuery, job.searchPeriod, phrase, pageNumber);
        stats.requests++;

        const result = await parseSerpPage(page, url);

        if (result.kind === 'end') {
          break;
        }

        for (const vacancy of result.vacancies) {
          saveVacancy(resumeId, vacancy);
          stats.inserted++;
        }

        stats.pages++;
        processed++;

        const progress = Math.min(
          99,
          Math.round(((index + processed / MAX_PAGES) / phrases.length) * 100),
        );

        updateJobProgress(jobId, {
          currentPhrase: phrase,
          processedPages: processed,
          progress,
        });
        updateJobStats(jobId, stats);

        if (delay > 0) {
          await sleep(delay);
        }

        pageNumber++;
      }

      updateJobProgress(jobId, {
        currentPhrase: phrase,
        totalPages: processed,
        processedPages: processed,
      });
    }

    finishJob(jobId, 'succeeded', null, stats);
  } catch (error) {
    finishJob(jobId, 'failed', error instanceof Error ? error.message : String(error), stats);
  } finally {
    await closeHhBrowser(resumeId).catch(() => undefined);
  }
}
