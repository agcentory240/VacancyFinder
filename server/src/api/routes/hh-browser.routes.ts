// Роуты браузерного профиля резюме: статус, создание (вход руками), закрытие.
import { Router } from 'express';

import {
  closeHhBrowser,
  getBrowserProfileDir,
  isBrowserProfileCreated,
  openHhLogin,
} from '../../../parsers/hh/login-hh.js';
import { getResumeById } from '../../db/repositories/resume.repository.js';

export const hhBrowserRouter = Router();

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Разбирает `resume_id` и проверяет, что резюме существует. */
function resolveResumeId(raw: string): number | null {
  const id = Number(raw);

  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  return getResumeById(id) ? id : null;
}

/** Статус профиля: `created`, если каталог профиля уже наполнен. */
hhBrowserRouter.get('/resume/:resume_id/browser-profile', (req, res) => {
  const resumeId = resolveResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    const created = isBrowserProfileCreated(resumeId);

    res.json({ ok: true, created, status: created ? 'created' : 'missing' });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

/**
 * Создаёт профиль и открывает браузер для ручной авторизации на сайтах поиска.
 * Повторный вызов переоткрывает браузер с тем же профилем.
 */
hhBrowserRouter.post('/resume/:resume_id/browser-profile', async (req, res) => {
  const resumeId = resolveResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    const { profileDir } = await openHhLogin(resumeId);

    res.status(201).json({ ok: true, created: true, status: 'created', profileDir });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

/** Закрывает открытый браузер профиля резюме (данные профиля сохраняются). */
hhBrowserRouter.post('/resume/:resume_id/browser-profile/close', async (req, res) => {
  const resumeId = resolveResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    const closed = await closeHhBrowser(resumeId);

    res.json({ ok: true, closed });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

/** Путь профиля резюме — для диагностики. */
hhBrowserRouter.get('/resume/:resume_id/browser-profile/path', (req, res) => {
  const resumeId = resolveResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  res.json({ ok: true, profileDir: getBrowserProfileDir(resumeId) });
});
