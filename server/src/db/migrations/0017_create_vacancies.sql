-- 0017_create_vacancies: вакансии, извлечённые из поисковой выдачи hh.ru.
-- id — идентификатор вакансии на hh.ru (из ссылки на карточку).
CREATE TABLE IF NOT EXISTS vacancies (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'hh',
  name TEXT NOT NULL,
  company TEXT,
  description TEXT,
  vacancy_full_text TEXT
);
