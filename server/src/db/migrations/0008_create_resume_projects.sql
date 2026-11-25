-- 0008_create_resume_projects: проекты кандидата (пет-проекты, рабочие проекты и т. п.).
-- Обязательны название и описание; ссылка, стек и роль — необязательны.
CREATE TABLE IF NOT EXISTS resume_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  resume_id INTEGER NOT NULL REFERENCES resume(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  url TEXT,
  description TEXT NOT NULL,
  stack TEXT,
  role TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS ix_resume_projects_resume
  ON resume_projects (resume_id);
