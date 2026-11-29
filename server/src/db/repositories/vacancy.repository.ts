// Вакансии (таблица vacancies). SQL только здесь, в сервисах — вызов функций репозитория.
import { getDb } from '../client.js';

/**
 * Удаляет вакансии источника hh по id (id вакансии на hh.ru).
 * Пустой список — ничего не делает. Возвращает число удалённых строк.
 */
export function deleteHhVacanciesByIds(vacancyIds: readonly string[]): number {
  const unique = [...new Set(vacancyIds.map((id) => id.trim()).filter((id) => id !== ''))];

  if (unique.length === 0) {
    return 0;
  }

  const placeholders = unique.map(() => '?').join(', ');
  const result = getDb()
    .prepare(`DELETE FROM vacancies WHERE source = 'hh' AND id IN (${placeholders})`)
    .run(...unique);

  return Number(result.changes);
}
