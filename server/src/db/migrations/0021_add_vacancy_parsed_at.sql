-- 0021_add_vacancy_parsed_at: время последней фиксации вакансии парсером (ISO-8601 UTC).
-- Нужно для сортировки списка найденных вакансий: свежие сверху.
-- У уже существующих строк значение пустое — они окажутся в конце списка.
ALTER TABLE vacancies ADD COLUMN parsed_at TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS ix_vacancies_parsed_at ON vacancies (parsed_at DESC, id DESC);
