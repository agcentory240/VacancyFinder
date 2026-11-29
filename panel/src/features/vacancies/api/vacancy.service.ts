// Сервис вакансий: сетевые вызовы без состояния.
import type { Job, VacancySearchPeriod, VacancySearchStartResult } from '@shared';

import { API_URL } from '@/lib/config';

/** Достаёт сообщение об ошибке из ответа сервера `{ ok: false, error }`. */
async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };

    if (typeof body.error === 'string' && body.error.trim()) {
      return body.error;
    }
  } catch {
    // Тело не JSON — используем статус.
  }

  return `Запрос не выполнен: ${response.status} ${response.statusText}`.trim();
}

export const vacancyService = {
  /** Ставит поиск вакансий в очередь и возвращает идентификатор задачи. */
  async startSearch(
    resumeId: number,
    searchPeriod: VacancySearchPeriod,
  ): Promise<VacancySearchStartResult> {
    const response = await fetch(`${API_URL}/vacancies/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resume_id: resumeId, search_period: searchPeriod }),
    });

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    return (await response.json()) as VacancySearchStartResult;
  },

  /** Читает статус задачи — используется для polling прогресса. */
  async getJob(jobId: number): Promise<Job> {
    const response = await fetch(`${API_URL}/jobs/${jobId}`);

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    return (await response.json()) as Job;
  },
};
