// Сервис вакансий: сетевые вызовы без состояния.
import type {
  Job,
  JobCancelResult,
  VacancyCleanupResult,
  VacancySearchPeriod,
  VacancySearchStartResult,
} from '@shared';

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

  /** Список задач очереди, новые сверху. */
  async listJobs(): Promise<Job[]> {
    const response = await fetch(`${API_URL}/jobs`);

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    return (await response.json()) as Job[];
  },

  /** Отменяет задачу, которая ещё не началась. */
  async cancelJob(jobId: number): Promise<Job> {
    const response = await fetch(`${API_URL}/jobs/${jobId}/cancel`, { method: 'POST' });

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    const body = (await response.json()) as JobCancelResult;

    return body.job;
  },

  /** Удаляет задачу, которая ещё не началась. */
  async deleteJob(jobId: number): Promise<void> {
    const response = await fetch(`${API_URL}/jobs/${jobId}`, { method: 'DELETE' });

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }
  },

  /** Удаляет все вакансии резюме: файлы, записи таблицы и задачи очереди. */
  async cleanupVacancies(resumeId: number): Promise<VacancyCleanupResult> {
    const response = await fetch(`${API_URL}/vacancies/resume/${resumeId}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    return (await response.json()) as VacancyCleanupResult;
  },
};
