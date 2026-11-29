-- 0012_add_resume_hh_search_query: готовый поисковый URL hh.ru для резюме.
-- Пользователь настраивает фильтры на сайте hh.ru и вставляет сформированный URL.
-- Поле необязательное: NULL — поиск по URL не настроен.
ALTER TABLE resume ADD COLUMN hh_search_query TEXT;
