// Задача очереди `vacancy_ai_analysis`: сбор полного текста вакансий «Не размечено»
// через браузер и детальный ИИ-анализ соответствия резюме.
// Запускается только планировщиком.
import {
  finishJob,
  getJobById,
  updateJobProgress,
  updateJobStats,
} from '../db/repositories/job.repository.js';

import { analyzeVacanciesForResume } from './vacancy-ai-analysis.service.js';
import { parseVacanciesDetails } from './vacancy-detail.service.js';

/**
 * Выполняет задачу `vacancy_ai_analysis`. Статус задачи уже выставлен в `running`
 * планировщиком. Сначала собирает полные описания, затем анализирует их батчами.
 * Прогресс и счётчики пишутся в `jobs`.
 */
export async function runVacancyAiAnalysis(jobId: number): Promise<void> {
  const job = getJobById(jobId);

  if (!job || job.type !== 'vacancy_ai_analysis' || job.status !== 'running') {
    return;
  }

  if (job.resumeId === null) {
    finishJob(jobId, 'failed', 'У задачи не указано резюме');
    return;
  }

  const resumeId = job.resumeId;
  const stats = {
    aiParsed: 0,
    aiAnalyzed: 0,
    aiErrors: 0,
  };

  try {
    updateJobProgress(jobId, {
      currentPhrase: 'Сбор полного текста вакансий',
      totalPages: null,
      processedPages: 0,
      progress: 2,
    });

    const detail = await parseVacanciesDetails({
      resumeId,
      onProgress: (processed, total) => {
        const ratio = total > 0 ? processed / total : 1;
        updateJobProgress(jobId, { progress: Math.min(45, 2 + Math.round(ratio * 43)) });
      },
    });

    stats.aiParsed = detail.parsed;
    stats.aiErrors += detail.errors;
    updateJobStats(jobId, stats);

    updateJobProgress(jobId, {
      currentPhrase: 'Детальный ИИ-анализ вакансий',
      totalPages: null,
      processedPages: 0,
      progress: 50,
    });

    const analysis = await analyzeVacanciesForResume({
      resumeId,
      onProgress: (processed, total) => {
        const ratio = total > 0 ? processed / total : 1;
        updateJobProgress(jobId, { progress: Math.min(99, 50 + Math.round(ratio * 49)) });
      },
    });

    stats.aiAnalyzed = analysis.analyzed;
    updateJobStats(jobId, stats);

    const skippedReason = [
      detail.parsed === 0 ? 'Не найдено вакансий для сбора описания' : null,
      analysis.skippedReason,
    ]
      .filter((reason): reason is string => reason !== null)
      .join('; ');

    finishJob(jobId, 'succeeded', skippedReason || null, stats);
  } catch (error) {
    stats.aiErrors += 1;
    updateJobStats(jobId, stats);

    finishJob(jobId, 'failed', error instanceof Error ? error.message : String(error), stats);
  }
}
