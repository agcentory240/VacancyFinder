// Сервис вакансий: сетевые вызовы без состояния.
import type {
  Job,
  JobCancelResult,
  VacancyAiAnalysisStartResult,
  VacancyAiFilterStartResult,
  VacancyCleanupResult,
  VacancyDeleteResult,
  VacancyListResult,
  VacancyResponseResult,
  VacancyReviewInput,
  VacancySearchPeriod,
  VacancySearchStartResult,
  VacancyStatus,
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

  /** Ставит в очередь ИИ-фильтрацию по стоп-словам всех непросмотренных вакансий. */
  async startAiFilter(): Promise<VacancyAiFilterStartResult> {
    const response = await fetch(`${API_URL}/vacancies/ai-filter`, { method: 'POST' });

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    return (await response.json()) as VacancyAiFilterStartResult;
  },

  /** Ставит в очередь детальный анализ вакансий «Не размечено» по резюме. */
  async startAiAnalysis(resumeId: number): Promise<VacancyAiAnalysisStartResult> {
    const response = await fetch(`${API_URL}/vacancies/ai-analysis`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resume_id: resumeId }),
    });

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    return (await response.json()) as VacancyAiAnalysisStartResult;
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

  /**
   * Читает страницу списка найденных вакансий (свежие сверху).
   * `resumeId` ограничивает выборку вакансиями резюме; null — все вакансии.
   * `minScore` оставляет только вакансии с процентом соответствия не ниже значения;
   * null — без фильтра по скору.
   * `includeRejected` false — исключает отклонённые вакансии; true — без фильтра.
   * `unmarkedOnly` true — только вакансии без статуса.
   * `status` — только вакансии с этим статусом; null — без фильтра по статусу.
   */
  async listVacancies(
    limit: number,
    cursor: string | null,
    resumeId: number | null,
    minScore: number | null = null,
    includeRejected = true,
    unmarkedOnly = false,
    status: VacancyStatus | null = null,
  ): Promise<VacancyListResult> {
    const params = new URLSearchParams({ limit: String(limit) });

    if (cursor) {
      params.set('cursor', cursor);
    }

    if (resumeId !== null) {
      params.set('resume_id', String(resumeId));
    }

    if (minScore !== null) {
      params.set('min_score', String(minScore));
    }

    if (!includeRejected) {
      params.set('include_rejected', 'false');
    }

    if (unmarkedOnly) {
      params.set('unmarked_only', 'true');
    }

    if (status !== null) {
      params.set('status', status);
    }

    const response = await fetch(`${API_URL}/vacancies?${params.toString()}`);

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    return (await response.json()) as VacancyListResult;
  },

  /** Удаляет вакансию: JSON-артефакты профилей резюме и запись в базе. */
  async deleteVacancy(vacancyId: string): Promise<VacancyDeleteResult> {
    const response = await fetch(`${API_URL}/vacancies/${encodeURIComponent(vacancyId)}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    return (await response.json()) as VacancyDeleteResult;
  },

  /** Сохраняет решение пользователя по вакансии (статус и признак просмотра). */
  async updateVacancy(vacancyId: string, input: VacancyReviewInput): Promise<void> {
    const response = await fetch(`${API_URL}/vacancies/${encodeURIComponent(vacancyId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }
  },

  /** Генерирует текст отклика на вакансию под указанное резюме. */
  async generateResponse(vacancyId: string, resumeId: number): Promise<string> {
    const response = await fetch(
      `${API_URL}/vacancies/${encodeURIComponent(vacancyId)}/response`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume_id: resumeId }),
      },
    );

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    const body = (await response.json()) as VacancyResponseResult;

    return body.response;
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
