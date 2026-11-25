-- 0005_create_resume_educations: образование кандидата.
-- level — код уровня образования; расшифровка хранится в shared, в БД только код.
-- graduation_year необязателен (NULL — ещё учится или год неизвестен).
CREATE TABLE IF NOT EXISTS resume_educations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  resume_id INTEGER NOT NULL REFERENCES resume(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  specialty TEXT NOT NULL,
  level TEXT NOT NULL CHECK (
    level IN (
      'SECONDARY',
      'SECONDARY_SPECIAL',
      'INCOMPLETE_HIGHER',
      'HIGHER',
      'BACHELOR',
      'MASTER'
    )
  ),
  graduation_year INTEGER CHECK (
    graduation_year IS NULL OR (graduation_year >= 1900 AND graduation_year <= 2100)
  ),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS ix_resume_educations_resume
  ON resume_educations (resume_id);
