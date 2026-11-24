// Сервис резюме: сетевые вызовы без состояния и без Redux.
import type { ResumeListItem } from '@shared';

import { API_URL } from '@/lib/config';

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`);

  if (!response.ok) {
    throw new Error(
      `Запрос не выполнен: ${response.status} ${response.statusText}`.trim(),
    );
  }

  return (await response.json()) as T;
}

export const resumeService = {
  /** Загружает список резюме с сервера. */
  getList(): Promise<ResumeListItem[]> {
    return getJson<ResumeListItem[]>('/resume');
  },
};
