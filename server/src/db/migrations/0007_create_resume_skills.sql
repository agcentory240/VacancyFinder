-- 0007_create_resume_skills: навыки кандидата, привязанные к резюме.
-- Обязательно только название навыка; дубликат имени в рамках одного резюме запрещён.
CREATE TABLE IF NOT EXISTS resume_skills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  resume_id INTEGER NOT NULL REFERENCES resume(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_resume_skills_resume_name
  ON resume_skills (resume_id, name);

CREATE INDEX IF NOT EXISTS ix_resume_skills_resume
  ON resume_skills (resume_id);
