// Сервис дашборда: сетевые вызовы без состояния.
import type { DashboardStats } from '@shared';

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

export const dashboardService = {
  /** Читает сводные показатели главной страницы и последнюю задачу очереди. */
  async getStats(): Promise<DashboardStats> {
    const response = await fetch(`${API_URL}/dashboard/stats`);

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    return (await response.json()) as DashboardStats;
  },
};
