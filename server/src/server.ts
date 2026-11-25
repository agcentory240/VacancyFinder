// Точка входа API-сервера (express).
import express from 'express';
import { closeHhBrowser, getHhContext, openHhLogin } from '../parsers/hh/login-hh.js';
import { migrate } from './db/migrate.js';
import { createResume, listResumes } from './db/repositories/resume.repository.js';

const PORT = 4999;

const app = express();

app.use(express.json());

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }

  next();
});

app.get('/', (_req, res) => {
  res.json(true);
});

app.get('/resume', (req, res) => {
  try {
    const raw = req.query.with_archive;
    const withArchive = raw === 'true' || raw === '1';

    res.json(listResumes({ withArchive }));
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

app.post('/resume', (req, res) => {
  const rawName: unknown = (req.body as { name?: unknown } | undefined)?.name;
  const name = typeof rawName === 'string' ? rawName.trim() : '';

  if (!name) {
    res.status(400).json({ ok: false, error: 'Название резюме обязательно' });
    return;
  }

  try {
    res.status(201).json(createResume(name));
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

app.get('/login-hh', async (_req, res) => {
  try {
    const context = await getHhContext();
    const { profileDir } = await openHhLogin(context);
    res.json({ ok: true, profileDir });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

app.get('/close-browser', async (_req, res) => {
  try {
    const closed = await closeHhBrowser();
    res.json({ ok: true, closed });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

const applied = migrate();

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(
    `server listening on http://localhost:${PORT}` +
      (applied.length ? ` | migrations: ${applied.join(', ')}` : ''),
  );
});
