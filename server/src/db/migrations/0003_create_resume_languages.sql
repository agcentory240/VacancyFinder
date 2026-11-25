-- 0003_create_resume_languages: языки, которыми владеет кандидат.
-- level — код CEFR (A1..C2); расшифровка уровней хранится в shared, в БД только код.
-- Уникальность (resume_id, language) запрещает дублирование одного языка в резюме.
CREATE TABLE IF NOT EXISTS resume_languages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  resume_id INTEGER NOT NULL REFERENCES resume(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_resume_languages_resume_language
  ON resume_languages (resume_id, language);

CREATE INDEX IF NOT EXISTS ix_resume_languages_resume
  ON resume_languages (resume_id);
