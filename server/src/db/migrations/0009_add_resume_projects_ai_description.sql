-- 0009_add_resume_projects_ai_description: расширенное описание проекта для генерации
-- сопроводительных писем (README, инструкции). Необязательное; в интерфейсе резюме не выводится.
ALTER TABLE resume_projects ADD COLUMN ai_description TEXT;
