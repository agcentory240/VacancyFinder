// Роуты работы с вакансиями: постановка поиска в очередь и очистка найденного.
import { Router } from 'express';

import { createJob, hasActiveJob } from '../../db/repositories/job.repository.js';
import { getResumeById } from '../../db/repositories/resume.repository.js';
import { cleanupResumeVacancies } from '../../services/vacancy-cleanup.service.js';

export const vacanciesRouter = Router();

/** Допустимые значения `search_period`: 7/3/1 — дни, 0 — за всё время. */
const SEARCH_PERIODS = [7, 3, 1, 0] as const;

type SearchPeriod = (typeof SEARCH_PERIODS)[number];

type Body = Record<string, unknown>;

function asBody(body: unknown): Body {
  return body && typeof body === 'object' ? (body as Body) : {};
}

function isSearchPeriod(value: unknown): value is SearchPeriod {
  return typeof value === 'number' && (SEARCH_PERIODS as readonly number[]).includes(value);
}

/**
 * POST /vacancies/search — ставит поиск вакансий в очередь и возвращает `jobId`.
 * Сама работа выполняется обработчиком задач; панель опрашивает `GET /jobs/:id`.
 */
vacanciesRouter.post('/vacancies/search', (req, res) => {
  const body = asBody(req.body);
  const resumeId = Number(body.resume_id);

  if (!Number.isInteger(resumeId) || resumeId <= 0) {
    res.status(400).json({ ok: false, error: 'Укажите корректный resume_id' });
    return;
  }

  if (!isSearchPeriod(body.search_period)) {
    res.status(400).json({
      ok: false,
      error: 'Поле search_period должно быть одним из значений: 7, 3, 1, 0',
    });
    return;
  }

  try {
    if (!getResumeById(resumeId)) {
      res.status(404).json({ ok: false, error: 'Резюме не найдено' });
      return;
    }

    // Не более одной активной задачи парсинга одновременно.
    if (hasActiveJob()) {
      res.status(409).json({ ok: false, error: 'Дождитесь завершения текущей задачи' });
      return;
    }

    const job = createJob({
      type: 'vacancy_search',
      resumeId,
      searchPeriod: body.search_period,
    });

    res.status(202).json({ ok: true, jobId: job.id, status: job.status });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

/**
 * DELETE /vacancies/resume/:resume_id — очищает вакансии резюме:
 * файлы артефактов, записи таблицы `vacancies` и задачи очереди по резюме.
 * Пока по резюме выполняется парсинг (`running`) — `409`.
 */
vacanciesRouter.delete('/vacancies/resume/:resume_id', (req, res) => {
  const resumeId = Number(req.params.resume_id);

  if (!Number.isInteger(resumeId) || resumeId <= 0) {
    res.status(400).json({ ok: false, error: 'Укажите корректный resume_id' });
    return;
  }

  try {
    if (!getResumeById(resumeId)) {
      res.status(404).json({ ok: false, error: 'Резюме не найдено' });
      return;
    }

    const result = cleanupResumeVacancies(resumeId);

    if (result.status === 'running') {
      res.status(409).json({
        ok: false,
        error: 'Нельзя очистить вакансии, пока по этому резюме выполняется парсинг',
      });
      return;
    }

    res.json({
      ok: true,
      removedFiles: result.removedFiles,
      removedVacancies: result.removedVacancies,
      removedJobs: result.removedJobs,
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});
