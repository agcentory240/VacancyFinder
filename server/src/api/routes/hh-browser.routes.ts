// Роуты управления браузером hh.ru: вход и закрытие контекста.
import { Router } from 'express';
import { closeHhBrowser, getHhContext, openHhLogin } from '../../../parsers/hh/login-hh.js';

export const hhBrowserRouter = Router();

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

hhBrowserRouter.get('/login-hh', async (_req, res) => {
  try {
    const context = await getHhContext();
    const { profileDir } = await openHhLogin(context);
    res.json({ ok: true, profileDir });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

hhBrowserRouter.get('/close-browser', async (_req, res) => {
  try {
    const closed = await closeHhBrowser();
    res.json({ ok: true, closed });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});
