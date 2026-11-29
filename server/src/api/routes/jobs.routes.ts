// Роуты очереди задач: список, детали и удаление.
// Выполнение задачи реализуется отдельным обработчиком позже.
import { Router } from 'express';

import { deleteJob, getJobById, listJobs } from '../../db/repositories/job.repository.js';

export const jobsRouter = Router();

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Разбирает `job_id` из пути; null — если это не положительное целое. */
function readJobId(value: string): number | null {
  const id = Number(value);

  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Список задач, новые сверху. */
jobsRouter.get('/jobs', (_req, res) => {
  try {
    res.json(listJobs());
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

/** Статус, прогресс и ошибка задачи. */
jobsRouter.get('/jobs/:job_id', (req, res) => {
  const id = readJobId(req.params.job_id);

  if (id === null) {
    res.status(404).json({ ok: false, error: 'Задача не найдена' });
    return;
  }

  try {
    const job = getJobById(id);

    if (!job) {
      res.status(404).json({ ok: false, error: 'Задача не найдена' });
      return;
    }

    res.json(job);
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

/** Удаление задачи; выполняющуюся задачу удалить нельзя. */
jobsRouter.delete('/jobs/:job_id', (req, res) => {
  const id = readJobId(req.params.job_id);

  if (id === null) {
    res.status(404).json({ ok: false, error: 'Задача не найдена' });
    return;
  }

  try {
    const result = deleteJob(id);

    if (result === 'not_found') {
      res.status(404).json({ ok: false, error: 'Задача не найдена' });
      return;
    }

    if (result === 'running') {
      res.status(409).json({ ok: false, error: 'Нельзя удалить выполняющуюся задачу' });
      return;
    }

    res.json({ ok: true, removed: 1 });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});
