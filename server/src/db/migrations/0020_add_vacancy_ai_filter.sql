-- 0020_add_vacancy_ai_filter: результат ИИ-фильтрации собранных вакансий по стоп-словам резюме.
-- ai_filtered — 0/1, вакансия уже проверена моделью (повторно не проверяется).
-- ai_reason_first — очень краткая причина вердикта от модели.
ALTER TABLE vacancies ADD COLUMN ai_filtered INTEGER NOT NULL DEFAULT 0 CHECK (ai_filtered IN (0, 1));
ALTER TABLE vacancies ADD COLUMN ai_reason_first TEXT;
