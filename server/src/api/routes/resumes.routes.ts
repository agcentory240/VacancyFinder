// Роуты работы с резюме.
import { Router } from 'express';
import {
  createResume,
  getResumeById,
  listResumes,
  setResumeArchive,
  updateResumeName,
} from '../../db/repositories/resume.repository.js';

export const resumesRouter = Router();

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

resumesRouter.get('/resume', (req, res) => {
  try {
    const raw = req.query.with_archive;
    const withArchive = raw === 'true' || raw === '1';

    res.json(listResumes({ withArchive }));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumesRouter.get('/resume/:resume_id', (req, res) => {
  const id = Number(req.params.resume_id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    const resume = getResumeById(id);

    if (!resume) {
      res.status(404).json({ ok: false, error: 'Резюме не найдено' });
      return;
    }

    res.json(resume);
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumesRouter.post('/resume', (req, res) => {
  const rawName: unknown = (req.body as { name?: unknown } | undefined)?.name;
  const name = typeof rawName === 'string' ? rawName.trim() : '';

  if (!name) {
    res.status(400).json({ ok: false, error: 'Название резюме обязательно' });
    return;
  }

  try {
    res.status(201).json(createResume(name));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumesRouter.patch('/resume/:resume_id', (req, res) => {
  const id = Number(req.params.resume_id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const body = (req.body ?? {}) as { name?: unknown; archive?: unknown };
  const hasName = body.name !== undefined;
  const hasArchive = body.archive !== undefined;

  if (!hasName && !hasArchive) {
    res.status(400).json({ ok: false, error: 'Нет данных для обновления' });
    return;
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';

  if (hasName && !name) {
    res.status(400).json({ ok: false, error: 'Название резюме обязательно' });
    return;
  }

  if (hasArchive && typeof body.archive !== 'boolean') {
    res.status(400).json({ ok: false, error: 'Поле archive должно быть boolean' });
    return;
  }

  try {
    let resume = getResumeById(id);

    if (!resume) {
      res.status(404).json({ ok: false, error: 'Резюме не найдено' });
      return;
    }

    if (hasName) {
      resume = updateResumeName(id, name);
    }

    if (hasArchive) {
      resume = setResumeArchive(id, body.archive as boolean);
    }

    if (!resume) {
      res.status(404).json({ ok: false, error: 'Резюме не найдено' });
      return;
    }

    res.json(resume);
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});
