-- 0015_create_jobs: очередь длительных задач (поиск вакансий и другие прогоны).
-- API ставит задачу в очередь и сразу возвращает jobId; панель опрашивает статус
-- через GET /jobs/:id (polling). Выполнение задачи реализуется обработчиком позже.
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (type IN ('vacancy_search')),
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'succeeded', 'partial', 'failed', 'cancelled')),
  resume_id INTEGER REFERENCES resume(id) ON DELETE CASCADE,
  search_period INTEGER CHECK (search_period IN (7, 3, 1, 0)),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  stats TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  started_at TEXT,
  finished_at TEXT
);

CREATE INDEX IF NOT EXISTS ix_jobs_status ON jobs (status);
CREATE INDEX IF NOT EXISTS ix_jobs_created_at ON jobs (created_at DESC);
CREATE INDEX IF NOT EXISTS ix_jobs_resume ON jobs (resume_id);
