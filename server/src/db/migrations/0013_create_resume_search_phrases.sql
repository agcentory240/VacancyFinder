-- 0013_create_resume_search_phrases: поисковые фразы, привязанные к резюме.
-- По этим фразам выполняется поиск вакансий на hh.ru.
-- Одна и та же фраза не может быть добавлена к резюме дважды.
CREATE TABLE IF NOT EXISTS resume_search_phrases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  resume_id INTEGER NOT NULL REFERENCES resume(id) ON DELETE CASCADE,
  phrase TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_resume_search_phrases_resume_phrase
  ON resume_search_phrases (resume_id, phrase);

CREATE INDEX IF NOT EXISTS ix_resume_search_phrases_resume
  ON resume_search_phrases (resume_id);
