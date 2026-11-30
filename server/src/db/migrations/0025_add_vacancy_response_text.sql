-- 0025_add_vacancy_response_text: текст отклика, связанный с вакансией.
-- Пустая строка — отклик не составлен. Миграции 0017–0024 не редактируются.
ALTER TABLE vacancies ADD COLUMN response_text TEXT NOT NULL DEFAULT '';
