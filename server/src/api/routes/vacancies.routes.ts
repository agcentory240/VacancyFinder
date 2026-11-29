// Роуты работы с вакансиями: запуск поиска по резюме.
import { Router } from 'express';
import { getResumeById } from '../../db/repositories/resume.repository.js';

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
 * POST /vacancies/search — заглушка запуска поиска вакансий.
 * Принимает ID резюме и период поиска, возвращает 202 без реального запуска.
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

    // Заглушка: реальный запуск сбора вакансий будет добавлен позже.
    res.status(202).json({
      ok: true,
      resume_id: resumeId,
      search_period: body.search_period,
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});
