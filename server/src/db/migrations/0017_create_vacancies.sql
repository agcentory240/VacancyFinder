-- 0017_create_vacancies: нормализованные вакансии hh.ru.
-- Вакансии не удаляются, а помечаются is_archived. Ключ дедупликации — (source, external_id).
CREATE TABLE IF NOT EXISTS vacancies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL DEFAULT 'hh',
  external_id TEXT NOT NULL,
  name TEXT NOT NULL,
  employer_external_id TEXT,
  employer_name TEXT,
  area_external_id TEXT,
  area_name TEXT,
  salary_from INTEGER,
  salary_to INTEGER,
  currency TEXT,
  salary_gross INTEGER CHECK (salary_gross IS NULL OR salary_gross IN (0, 1)),
  experience TEXT,
  employment TEXT,
  schedule TEXT,
  description_text TEXT,
  description_html TEXT,
  key_skills TEXT,
  published_at TEXT,
  alternate_url TEXT,
  vacancy_full_text TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  raw_json TEXT,
  first_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  CHECK (salary_from IS NULL OR salary_to IS NULL OR salary_from <= salary_to)
);

-- Дедупликация: одна запись на вакансию источника.
CREATE UNIQUE INDEX IF NOT EXISTS ux_vacancies_source_external
  ON vacancies (source, external_id);

-- Лента вакансий и фильтр по региону.
CREATE INDEX IF NOT EXISTS ix_vacancies_published_at ON vacancies (published_at DESC);
CREATE INDEX IF NOT EXISTS ix_vacancies_area ON vacancies (area_external_id);
