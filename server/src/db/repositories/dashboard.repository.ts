// Сводные показатели дашборда. SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';

/**
 * Минимальный процент соответствия, при котором вакансия считается отобранной.
 * Синхронизировано с `VACANCY_SUITABLE_MIN_SCORE` в `shared/src/index.ts`.
 */
export const DASHBOARD_SUITABLE_MIN_SCORE = 40;

/** Сводные показатели дашборда (без последнего запуска задачи). */
export interface DashboardCounters {
  /** Всего загруженных вакансий hh. */
  totalVacancies: number;
  /** Всего активных (не архивных) резюме. */
  totalResumes: number;
  /** Вакансии со скором детального анализа не ниже порога подходящих. */
  totalSelected: number;
  /** Вакансии, по которым пользователь откликнулся. */
  totalApplied: number;
  /** Отобранные вакансии без решения пользователя. */
  newSelected: number;
}

interface DashboardCountersRow {
  total_vacancies: number;
  total_resumes: number;
  total_selected: number;
  total_applied: number;
  new_selected: number;
}

/**
 * Считает сводные показатели главной страницы одним запросом.
 * `minScore` — порог процента соответствия для «отобранных» вакансий.
 */
export function getDashboardCounters(
  minScore: number = DASHBOARD_SUITABLE_MIN_SCORE,
): DashboardCounters {
  const row = getDb()
    .prepare(
      `SELECT
         (SELECT COUNT(*)
            FROM vacancies
           WHERE source = 'hh') AS total_vacancies,
         (SELECT COUNT(*)
            FROM resume
           WHERE archive = 0) AS total_resumes,
         (SELECT COUNT(*)
            FROM vacancies
           WHERE source = 'hh'
             AND ai_score IS NOT NULL
             AND ai_score >= ?) AS total_selected,
         (SELECT COUNT(*)
            FROM vacancies
           WHERE source = 'hh'
             AND status = 'applied') AS total_applied,
         (SELECT COUNT(*)
            FROM vacancies
           WHERE source = 'hh'
             AND status IS NULL
             AND ai_score IS NOT NULL
             AND ai_score >= ?) AS new_selected`,
    )
    .get(minScore, minScore) as unknown as DashboardCountersRow;

  return {
    totalVacancies: Number(row.total_vacancies),
    totalResumes: Number(row.total_resumes),
    totalSelected: Number(row.total_selected),
    totalApplied: Number(row.total_applied),
    newSelected: Number(row.new_selected),
  };
}
