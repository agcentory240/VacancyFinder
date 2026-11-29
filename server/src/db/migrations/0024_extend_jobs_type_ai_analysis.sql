-- 0024_extend_jobs_type_ai_analysis: разрешает тип задачи `vacancy_ai_analysis`
-- (сбор полного текста вакансий через браузер + детальный ИИ-анализ).
-- SQLite не позволяет изменить CHECK-ограничение на месте, поэтому таблица
-- пересоздаётся с расширенным списком типов и переносом существующих строк.
CREATE TABLE jobs_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (
    type IN ('vacancy_search', 'vacancy_ai_filter', 'vacancy_ai_analysis')
  ),
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'succeeded', 'partial', 'failed', 'cancelled')),
  resume_id INTEGER REFERENCES resume(id) ON DELETE CASCADE,
  search_period INTEGER CHECK (search_period IN (7, 3, 1, 0)),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  stats TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  started_at TEXT,
  finished_at TEXT,
  current_phrase TEXT,
  total_pages INTEGER,
  processed_pages INTEGER NOT NULL DEFAULT 0
);

INSERT INTO jobs_new (
  id,
  type,
  status,
  resume_id,
  search_period,
  progress,
  stats,
  error_message,
  created_at,
  started_at,
  finished_at,
  current_phrase,
  total_pages,
  processed_pages
)
SELECT
  id,
  type,
  status,
  resume_id,
  search_period,
  progress,
  stats,
  error_message,
  created_at,
  started_at,
  finished_at,
  current_phrase,
  total_pages,
  processed_pages
FROM jobs;

DROP TABLE jobs;

ALTER TABLE jobs_new RENAME TO jobs;

CREATE INDEX IF NOT EXISTS ix_jobs_status ON jobs (status);
CREATE INDEX IF NOT EXISTS ix_jobs_created_at ON jobs (created_at DESC);
CREATE INDEX IF NOT EXISTS ix_jobs_resume ON jobs (resume_id);
