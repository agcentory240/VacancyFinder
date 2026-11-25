-- 0006_create_resume_courses: повышение квалификации и курсы кандидата.
-- Обязательно только название; организация, специализация и год окончания — необязательны.
CREATE TABLE IF NOT EXISTS resume_courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  resume_id INTEGER NOT NULL REFERENCES resume(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  organization TEXT,
  specialty TEXT,
  graduation_year INTEGER CHECK (
    graduation_year IS NULL OR (graduation_year >= 1900 AND graduation_year <= 2100)
  ),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS ix_resume_courses_resume
  ON resume_courses (resume_id);
