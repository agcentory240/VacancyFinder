// Задача очереди `vacancy_ai_filter`: ручной проход ИИ-фильтрации по стоп-словам
// для всех непросмотренных вакансий из списка. Запускается только планировщиком.
import {
  finishJob,
  getJobById,
  updateJobProgress,
  updateJobStats,
} from '../db/repositories/job.repository.js';

import { filterUnviewedVacanciesByStopWords } from './vacancy-ai-filter.service.js';

/**
 * Выполняет задачу `vacancy_ai_filter`. Статус задачи уже выставлен в `running`
 * планировщиком. Прогресс и счётчики пишутся в `jobs`.
 */
export async function runUnviewedVacanciesAiFilter(jobId: number): Promise<void> {
  const job = getJobById(jobId);

  if (!job || job.type !== 'vacancy_ai_filter' || job.status !== 'running') {
    return;
  }

  const stats = {
    aiChecked: 0,
    aiRejected: 0,
    aiErrors: 0,
  };

  try {
    updateJobProgress(jobId, {
      currentPhrase: 'ИИ-фильтрация по стоп-словам',
      totalPages: null,
      processedPages: 0,
      progress: 5,
    });

    const result = await filterUnviewedVacanciesByStopWords({
      onProgress: (processed, total) => {
        const ratio = total > 0 ? processed / total : 1;
        updateJobProgress(jobId, { progress: Math.min(99, 5 + Math.round(ratio * 94)) });
      },
    });

    stats.aiChecked = result.checked;
    stats.aiRejected = result.rejected;
    updateJobStats(jobId, stats);

    finishJob(jobId, 'succeeded', result.skippedReason, stats);
  } catch (error) {
    stats.aiErrors += 1;
    updateJobStats(jobId, stats);

    finishJob(jobId, 'failed', error instanceof Error ? error.message : String(error), stats);
  }
}
