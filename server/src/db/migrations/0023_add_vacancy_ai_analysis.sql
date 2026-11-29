-- 0023_add_vacancy_ai_analysis: результат детального ИИ-анализа вакансии.
-- ai_score — процент соответствия резюме, 0..100; NULL — анализ ещё не выполнялся.
-- ai_analysis — текст детального анализа с рекомендациями.
-- ai_analyzed — 0/1, вакансия прошла детальный анализ (повторно не анализируется).
-- responded — 0/1, на странице вакансии найден признак «Вы откликнулись».
ALTER TABLE vacancies ADD COLUMN ai_score INTEGER CHECK (
  ai_score IS NULL OR ai_score BETWEEN 0 AND 100
);
ALTER TABLE vacancies ADD COLUMN ai_analysis TEXT;
ALTER TABLE vacancies ADD COLUMN ai_analyzed INTEGER NOT NULL DEFAULT 0 CHECK (ai_analyzed IN (0, 1));
ALTER TABLE vacancies ADD COLUMN responded INTEGER NOT NULL DEFAULT 0 CHECK (responded IN (0, 1));
