// Сбор вакансий hh.ru по настройкам резюме.
// Запускается только планировщиком очереди (server/src/jobs/scheduler.ts),
// HTTP-роутов у этого сценария нет.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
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
import {
  listExistingHhVacancyIds,
  listPreselectedVacancyIds,
  upsertHhVacancies,
} from '../db/repositories/vacancy.repository.js';

import { analyzeVacanciesForResume } from './vacancy-ai-analysis.service.js';
import { filterVacanciesByStopWords } from './vacancy-ai-filter.service.js';
import { listResumeVacancyIds } from './vacancy-artifacts.js';
import { parseVacanciesDetails } from './vacancy-detail.service.js';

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
 * Если файл уже существует — не перезаписывает его и возвращает false:
 * повторно найденная вакансия пропускается, собранный ранее текст сохраняется.
 * Поле `vacancy_full_text` в новом файле пустое — заполняется отдельным проходом.
 */
function saveVacancy(resumeId: number, vacancy: ParsedVacancy): boolean {
  const dir = path.join(getResumeArtifactsDir(resumeId), 'vacancies', 'hh.ru');
  mkdirSync(dir, { recursive: true });

  const file = path.join(dir, `${vacancy.id}.json`);

  if (existsSync(file)) {
    return false;
  }

  const payload = {
    id: vacancy.id,
    url: vacancy.url,
    name: vacancy.name,
    company: vacancy.company,
    description: vacancy.description,
    vacancy_full_text: '',
  };

  writeFileSync(file, JSON.stringify(payload, null, 2), 'utf8');

  return true;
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
    aiChecked: 0,
    aiRejected: 0,
    aiErrors: 0,
    aiParsed: 0,
    aiAnalyzed: 0,
  };
  const delay = requestDelayMs();
  /** id вакансий, уже сохранённых для резюме в JSON-артефактах. */
  const knownIds = new Set(listResumeVacancyIds(resumeId));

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

        // Вакансии, уже известные по файлу резюме или записи в базе, пропускаются:
        // файл не перезаписывается, повторный upsert не выполняется.
        const knownInDb = new Set(
          listExistingHhVacancyIds(result.vacancies.map((vacancy) => vacancy.id)),
        );
        const fresh: ParsedVacancy[] = [];

        for (const vacancy of result.vacancies) {
          if (knownIds.has(vacancy.id) || knownInDb.has(vacancy.id)) {
            stats.skipped++;
            continue;
          }

          if (!saveVacancy(resumeId, vacancy)) {
            stats.skipped++;
            continue;
          }

          knownIds.add(vacancy.id);
          fresh.push(vacancy);
        }

        if (fresh.length > 0) {
          const saved = upsertHhVacancies(fresh);
          stats.inserted += saved.inserted;
          stats.updated += saved.updated;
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

    // ИИ-фильтрация по стоп-словам резюме: только после полного обхода выдачи.
    updateJobProgress(jobId, {
      currentPhrase: 'ИИ-фильтрация по стоп-словам',
      totalPages: null,
      processedPages: 0,
      progress: 82,
    });

    let aiError: string | null = null;

    try {
      const aiResult = await filterVacanciesByStopWords({
        resumeId,
        onProgress: (processed, total) => {
          const ratio = total > 0 ? processed / total : 1;
          updateJobProgress(jobId, { progress: Math.min(90, 82 + Math.round(ratio * 8)) });
        },
      });

      stats.aiChecked = aiResult.checked;
      stats.aiRejected = aiResult.rejected;
      updateJobStats(jobId, stats);
    } catch (error) {
      // Сбор вакансий уже выполнен — сбой ИИ не отменяет результат, но задача `partial`.
      aiError = error instanceof Error ? error.message : String(error);
      stats.aiErrors += 1;
      updateJobStats(jobId, stats);
    }

    // Автоматический детальный проход — только по вакансиям этого резюме,
    // прошедшим предварительный фильтр и оставшимся «Не размечено».
    const preselectedIds = listPreselectedVacancyIds(listResumeVacancyIds(resumeId));

    updateJobProgress(jobId, {
      currentPhrase: 'Сбор полного текста вакансий',
      totalPages: null,
      processedPages: 0,
      progress: 90,
    });

    try {
      const detail = await parseVacanciesDetails({
        resumeId,
        vacancyIds: preselectedIds,
        onProgress: (processed, total) => {
          const ratio = total > 0 ? processed / total : 1;
          updateJobProgress(jobId, { progress: Math.min(95, 90 + Math.round(ratio * 5)) });
        },
      });

      stats.aiParsed = detail.parsed;
      stats.aiErrors += detail.errors;
      updateJobStats(jobId, stats);

      updateJobProgress(jobId, {
        currentPhrase: 'Детальный ИИ-анализ вакансий',
        totalPages: null,
        processedPages: 0,
        progress: 95,
      });

      const analysis = await analyzeVacanciesForResume({
        resumeId,
        vacancyIds: preselectedIds,
        onProgress: (processed, total) => {
          const ratio = total > 0 ? processed / total : 1;
          updateJobProgress(jobId, { progress: Math.min(99, 95 + Math.round(ratio * 4)) });
        },
      });

      stats.aiAnalyzed = analysis.analyzed;
      updateJobStats(jobId, stats);
    } catch (error) {
      const detailError = error instanceof Error ? error.message : String(error);
      aiError = aiError ? `${aiError}; ${detailError}` : detailError;
      stats.aiErrors += 1;
      updateJobStats(jobId, stats);
    }

    finishJob(jobId, aiError ? 'partial' : 'succeeded', aiError, stats);
  } catch (error) {
    finishJob(jobId, 'failed', error instanceof Error ? error.message : String(error), stats);
  } finally {
    await closeHhBrowser(resumeId).catch(() => undefined);
  }
}
