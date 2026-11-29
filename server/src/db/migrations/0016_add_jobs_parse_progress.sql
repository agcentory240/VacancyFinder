-- 0016_add_jobs_parse_progress: постраничный прогресс обхода поисковых фраз.
-- Обработчик vacancy_search последовательно перебирает фразы резюме и страницы
-- выдачи; эти колонки показывают текущую фразу и счётчик обработанных страниц.
ALTER TABLE jobs ADD COLUMN current_phrase TEXT;
ALTER TABLE jobs ADD COLUMN total_pages INTEGER;
ALTER TABLE jobs ADD COLUMN processed_pages INTEGER NOT NULL DEFAULT 0;
