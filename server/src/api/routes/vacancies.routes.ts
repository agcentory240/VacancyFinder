// Роуты работы с вакансиями: постановка поиска в очередь, список найденного и очистка.
import { Router } from 'express';

import { createJob, hasActiveJob } from '../../db/repositories/job.repository.js';
import { getResumeById } from '../../db/repositories/resume.repository.js';
import {
  deleteHhVacanciesByIds,
  listVacancies,
  updateVacancyReview,
  type VacancyListCursor,
} from '../../db/repositories/vacancy.repository.js';
import { AiError, type AiErrorCode } from '../../services/ai.service.js';
import { deleteVacancyArtifacts, listResumeVacancyIds } from '../../services/vacancy-artifacts.js';
import { cleanupResumeVacancies } from '../../services/vacancy-cleanup.service.js';
import { generateVacancyResponse } from '../../services/vacancy-response.service.js';

export const vacanciesRouter = Router();

/** Допустимые значения `search_period`: 7/3/1 — дни, 0 — за всё время. */
const SEARCH_PERIODS = [7, 3, 1, 0] as const;

/** Допустимые статусы вакансии (решение пользователя). */
const VACANCY_STATUSES = ['applied', 'wrong_profile', 'ignored', 'rejected'] as const;

type VacancyStatus = (typeof VACANCY_STATUSES)[number];

/** Пагинация списка найденных вакансий. */
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

type SearchPeriod = (typeof SEARCH_PERIODS)[number];

type Body = Record<string, unknown>;

/** Разбирает курсор вида `<parsed_at>|<id>`; null — курсор не задан или некорректен. */
function parseCursor(value: unknown): VacancyListCursor | null {
  if (typeof value !== 'string' || value === '') {
    return null;
  }

  const separator = value.lastIndexOf('|');

  if (separator <= 0) {
    return null;
  }

  return { parsedAt: value.slice(0, separator), id: value.slice(separator + 1) };
}

/** Сериализует курсор обратно в строку для ответа. */
function formatCursor(cursor: VacancyListCursor): string {
  return `${cursor.parsedAt}|${cursor.id}`;
}

function asBody(body: unknown): Body {
  return body && typeof body === 'object' ? (body as Body) : {};
}

function isSearchPeriod(value: unknown): value is SearchPeriod {
  return typeof value === 'number' && (SEARCH_PERIODS as readonly number[]).includes(value);
}

/** HTTP-статус для кода ошибки ИИ. */
function aiStatus(code: AiErrorCode): number {
  switch (code) {
    case 'AI_NOT_CONFIGURED':
      return 503;
    case 'AI_INVALID_REQUEST':
      return 400;
    case 'AI_RATE_LIMITED':
      return 429;
    case 'AI_TIMEOUT':
      return 504;
    case 'AI_ABORTED':
      return 499;
    default:
      return 502;
  }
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
 * GET /vacancies — страница списка найденных вакансий, свежие сверху.
 * Пагинация курсорная: `limit` (1..200, по умолчанию 50) + `cursor`.
 * Возвращаются вакансии всех статусов; `include_rejected=false` исключает
 * вакансии со статусом `rejected` (по умолчанию `true`), `unmarked_only=true`
 * оставляет только вакансии без статуса (по умолчанию `false`); `status`
 * оставляет только вакансии с указанным статусом.
 * Необязательный `resume_id` ограничивает выборку вакансиями этого резюме
 * (связь через JSON-артефакты профиля), `min_score` — только вакансии с
 * процентом соответствия не ниже указанного.
 */
vacanciesRouter.get('/vacancies', (req, res) => {
  const rawLimit = req.query.limit;
  const limit = rawLimit === undefined ? DEFAULT_LIMIT : Number(rawLimit);

  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    res.status(400).json({
      ok: false,
      error: `Параметр limit должен быть целым числом от 1 до ${MAX_LIMIT}`,
    });
    return;
  }

  const rawCursor = req.query.cursor;
  const cursor = parseCursor(rawCursor);

  if (rawCursor !== undefined && rawCursor !== '' && cursor === null) {
    res.status(400).json({ ok: false, error: 'Некорректный параметр cursor' });
    return;
  }

  const rawMinScore = req.query.min_score;
  let minScore: number | null = null;

  if (rawMinScore !== undefined && rawMinScore !== '') {
    minScore = Number(rawMinScore);

    if (!Number.isInteger(minScore) || minScore < 0 || minScore > 100) {
      res.status(400).json({
        ok: false,
        error: 'Параметр min_score должен быть целым числом от 0 до 100',
      });
      return;
    }
  }

  const rawIncludeRejected = req.query.include_rejected;
  let includeRejected = true;

  if (rawIncludeRejected !== undefined && rawIncludeRejected !== '') {
    if (rawIncludeRejected === 'false' || rawIncludeRejected === '0') {
      includeRejected = false;
    } else if (rawIncludeRejected !== 'true' && rawIncludeRejected !== '1') {
      res.status(400).json({
        ok: false,
        error: 'Параметр include_rejected должен быть true или false',
      });
      return;
    }
  }

  const rawUnmarkedOnly = req.query.unmarked_only;
  let unmarkedOnly = false;

  if (rawUnmarkedOnly !== undefined && rawUnmarkedOnly !== '') {
    if (rawUnmarkedOnly === 'true' || rawUnmarkedOnly === '1') {
      unmarkedOnly = true;
    } else if (rawUnmarkedOnly !== 'false' && rawUnmarkedOnly !== '0') {
      res.status(400).json({
        ok: false,
        error: 'Параметр unmarked_only должен быть true или false',
      });
      return;
    }
  }

  const rawStatus = req.query.status;
  let status: VacancyStatus | null = null;

  if (rawStatus !== undefined && rawStatus !== '') {
    if (
      typeof rawStatus !== 'string' ||
      !(VACANCY_STATUSES as readonly string[]).includes(rawStatus)
    ) {
      res.status(400).json({
        ok: false,
        error: `Параметр status должен быть одним из значений: ${VACANCY_STATUSES.join(', ')}`,
      });
      return;
    }

    status = rawStatus as VacancyStatus;
  }

  const rawResumeId = req.query.resume_id;
  let vacancyIds: string[] | null = null;

  if (rawResumeId !== undefined && rawResumeId !== '') {
    const resumeId = Number(rawResumeId);

    if (!Number.isInteger(resumeId) || resumeId <= 0) {
      res.status(400).json({ ok: false, error: 'Укажите корректный resume_id' });
      return;
    }

    try {
      if (!getResumeById(resumeId)) {
        res.status(404).json({ ok: false, error: 'Резюме не найдено' });
        return;
      }

      vacancyIds = listResumeVacancyIds(resumeId);
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
      return;
    }
  }

  try {
    const page = listVacancies({
      limit,
      cursor,
      vacancyIds,
      minScore,
      includeRejected,
      unmarkedOnly,
      status,
    });

    res.json({
      ok: true,
      items: page.items,
      total: page.total,
      nextCursor: page.nextCursor ? formatCursor(page.nextCursor) : null,
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

/**
 * DELETE /vacancies/:vacancy_id — удаляет вакансию: JSON-артефакты всех профилей резюме
 * (`resume/<resume_id>/vacancies/hh.ru/<id>.json`) и запись таблицы `vacancies`.
 * Ответ `{ ok: true, removedFiles, removedVacancies }`.
 */
vacanciesRouter.delete('/vacancies/:vacancy_id', (req, res) => {
  const vacancyId = String(req.params.vacancy_id ?? '').trim();

  if (vacancyId === '') {
    res.status(400).json({ ok: false, error: 'Укажите корректный id вакансии' });
    return;
  }

  try {
    const removedFiles = deleteVacancyArtifacts(vacancyId);
    const removedVacancies = deleteHhVacanciesByIds([vacancyId]);

    res.json({ ok: true, removedFiles, removedVacancies });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

/**
 * PATCH /vacancies/:vacancy_id — сохраняет решение пользователя по вакансии.
 * Тело: `{ status, viewed?, response_text? }`; `viewed` по умолчанию true,
 * `response_text` не передан — текст отклика не меняется.
 */
vacanciesRouter.patch('/vacancies/:vacancy_id', (req, res) => {
  const vacancyId = String(req.params.vacancy_id ?? '').trim();

  if (vacancyId === '') {
    res.status(400).json({ ok: false, error: 'Укажите корректный id вакансии' });
    return;
  }

  const body = asBody(req.body);
  const status = body.status;

  if (typeof status !== 'string' || !(VACANCY_STATUSES as readonly string[]).includes(status)) {
    res.status(400).json({
      ok: false,
      error: `Поле status должно быть одним из значений: ${VACANCY_STATUSES.join(', ')}`,
    });
    return;
  }

  if (body.viewed !== undefined && typeof body.viewed !== 'boolean') {
    res.status(400).json({ ok: false, error: 'Поле viewed должно быть true или false' });
    return;
  }

  if (body.response_text !== undefined && typeof body.response_text !== 'string') {
    res.status(400).json({ ok: false, error: 'Поле response_text должно быть строкой' });
    return;
  }

  try {
    const updated = updateVacancyReview(vacancyId, {
      status,
      viewed: body.viewed === undefined ? true : body.viewed,
      responseText: body.response_text,
    });

    if (!updated) {
      res.status(404).json({ ok: false, error: 'Вакансия не найдена' });
      return;
    }

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

/**
 * POST /vacancies/:vacancy_id/response — генерирует текст отклика на вакансию
 * под указанное резюме. Тело: `{ resume_id }`. Ответ `{ ok: true, response }`.
 * Требует собранный полный текст вакансии; при его отсутствии — `409`.
 */
vacanciesRouter.post('/vacancies/:vacancy_id/response', async (req, res) => {
  const vacancyId = String(req.params.vacancy_id ?? '').trim();

  if (vacancyId === '') {
    res.status(400).json({ ok: false, error: 'Укажите корректный id вакансии' });
    return;
  }

  const body = asBody(req.body);
  const resumeId = Number(body.resume_id);

  if (!Number.isInteger(resumeId) || resumeId <= 0) {
    res.status(400).json({ ok: false, error: 'Укажите корректный resume_id' });
    return;
  }

  try {
    const outcome = await generateVacancyResponse({ vacancyId, resumeId });

    switch (outcome.status) {
      case 'resume_not_found':
        res.status(404).json({ ok: false, error: 'Резюме не найдено' });
        return;
      case 'vacancy_not_found':
        res.status(404).json({ ok: false, error: 'Вакансия не найдена' });
        return;
      case 'no_full_text':
        res.status(409).json({
          ok: false,
          error: 'Сначала соберите полный текст вакансии (детальный анализ)',
        });
        return;
      case 'ok':
        res.json({ ok: true, response: outcome.text });
        return;
    }
  } catch (error) {
    if (error instanceof AiError) {
      res.status(aiStatus(error.code)).json({
        ok: false,
        error: error.message,
        code: error.code,
      });
      return;
    }

    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

/**
 * POST /vacancies/ai-filter — ставит в очередь ручную ИИ-фильтрацию по стоп-словам
 * для всех непросмотренных вакансий. Работа выполняется обработчиком задач,
 * панель опрашивает `GET /jobs/:id`.
 */
vacanciesRouter.post('/vacancies/ai-filter', (_req, res) => {
  try {
    // Не более одной активной задачи одновременно.
    if (hasActiveJob()) {
      res.status(409).json({ ok: false, error: 'Дождитесь завершения текущей задачи' });
      return;
    }

    const job = createJob({ type: 'vacancy_ai_filter' });

    res.status(202).json({ ok: true, jobId: job.id, status: job.status });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

/**
 * POST /vacancies/ai-analysis — ставит в очередь детальный анализ вакансий
 * «Не размечено»: сбор полного текста через браузер и оценка соответствия резюме.
 * Тело: `{ resume_id }`. Работа выполняется обработчиком задач,
 * панель опрашивает `GET /jobs/:id`.
 */
vacanciesRouter.post('/vacancies/ai-analysis', (req, res) => {
  const body = asBody(req.body);
  const resumeId = Number(body.resume_id);

  if (!Number.isInteger(resumeId) || resumeId <= 0) {
    res.status(400).json({ ok: false, error: 'Укажите корректный resume_id' });
    return;
  }

  try {
    if (!getResumeById(resumeId)) {
      res.status(404).json({ ok: false, error: 'Резюме не найдено' });
      return;
    }

    // Не более одной активной задачи одновременно.
    if (hasActiveJob()) {
      res.status(409).json({ ok: false, error: 'Дождитесь завершения текущей задачи' });
      return;
    }

    const job = createJob({ type: 'vacancy_ai_analysis', resumeId });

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
