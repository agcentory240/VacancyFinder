-- 0014_create_resume_stop_words: стоп-слова, привязанные к резюме.
-- Вакансия, в названии которой есть стоп-слово, признаётся негодной к рассмотрению.
-- Одно и то же стоп-слово не может быть добавлено к резюме дважды.
CREATE TABLE IF NOT EXISTS resume_stop_words (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  resume_id INTEGER NOT NULL REFERENCES resume(id) ON DELETE CASCADE,
  word TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_resume_stop_words_resume_word
  ON resume_stop_words (resume_id, word);

CREATE INDEX IF NOT EXISTS ix_resume_stop_words_resume
  ON resume_stop_words (resume_id);
