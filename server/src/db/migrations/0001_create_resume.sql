-- 0001_create_resume: таблица резюме пользователя.
-- archive хранится как INTEGER 0/1 (в API отдаётся boolean).
CREATE TABLE IF NOT EXISTS resume (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  archive INTEGER NOT NULL DEFAULT 0 CHECK (archive IN (0, 1))
);
