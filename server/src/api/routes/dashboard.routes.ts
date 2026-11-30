// Роут дашборда: сводные показатели главной страницы панели.
import { Router } from 'express';

import { getDashboardCounters } from '../../db/repositories/dashboard.repository.js';
import { getLatestJob } from '../../db/repositories/job.repository.js';

export const dashboardRouter = Router();

/**
 * GET /dashboard/stats — счётчики вакансий и резюме, а также последняя задача очереди.
 * Панель опрашивает роут с интервалом (30 с).
 */
dashboardRouter.get('/dashboard/stats', (_req, res) => {
  try {
    res.json({
      ok: true,
      ...getDashboardCounters(),
      lastJob: getLatestJob(),
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});
