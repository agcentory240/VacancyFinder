-- 0019_extend_vacancy_status_rejected: добавляет значение статуса 'rejected' («Отклонено»).
-- SQLite не позволяет менять CHECK через ALTER, поэтому таблица пересоздаётся
-- с сохранением данных. Миграция 0018 не редактируется (уже применена).
CREATE TABLE vacancies_new (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'hh',
  name TEXT NOT NULL,
  company TEXT,
  description TEXT,
  vacancy_full_text TEXT,
  url TEXT,
  viewed INTEGER NOT NULL DEFAULT 0,
  status TEXT CHECK (
    status IS NULL OR status IN ('applied', 'wrong_profile', 'ignored', 'rejected')
  )
);

INSERT INTO vacancies_new (
  id, source, name, company, description, vacancy_full_text, url, viewed, status
)
SELECT id, source, name, company, description, vacancy_full_text, url, viewed, status
FROM vacancies;

DROP TABLE vacancies;

ALTER TABLE vacancies_new RENAME TO vacancies;
