-- 0004_add_native_language_level: уровень «Родной язык» (NATIVE).
-- SQLite не позволяет изменить CHECK-ограничение через ALTER, поэтому таблица
-- пересоздаётся: новая структура → перенос данных → удаление старой → переименование.
CREATE TABLE resume_languages_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  resume_id INTEGER NOT NULL REFERENCES resume(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'NATIVE')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

INSERT INTO resume_languages_new (id, resume_id, language, level, created_at)
  SELECT id, resume_id, language, level, created_at FROM resume_languages;

DROP TABLE resume_languages;

ALTER TABLE resume_languages_new RENAME TO resume_languages;

CREATE UNIQUE INDEX IF NOT EXISTS ux_resume_languages_resume_language
  ON resume_languages (resume_id, language);

CREATE INDEX IF NOT EXISTS ix_resume_languages_resume
  ON resume_languages (resume_id);
