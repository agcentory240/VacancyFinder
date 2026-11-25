-- 0010_create_resume_experiences: опыт работы кандидата.
-- Обязательны позиция, компания, должность, месяц и год начала, обязанности.
-- Месяц/год окончания, достижения, стек и доп. информация для ИИ — необязательны.
CREATE TABLE IF NOT EXISTS resume_experiences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  resume_id INTEGER NOT NULL REFERENCES resume(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  company TEXT NOT NULL,
  title TEXT NOT NULL,
  start_month INTEGER NOT NULL CHECK (start_month BETWEEN 1 AND 12),
  start_year INTEGER NOT NULL CHECK (start_year BETWEEN 1900 AND 2100),
  end_month INTEGER CHECK (end_month BETWEEN 1 AND 12),
  end_year INTEGER CHECK (end_year BETWEEN 1900 AND 2100),
  responsibilities TEXT NOT NULL,
  achievements TEXT,
  ai_description TEXT,
  stack TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS ix_resume_experiences_resume
  ON resume_experiences (resume_id, position);
