-- 0011_add_resume_about_fields: должность, специализации и блок «Обо мне».
-- Все три поля обязательны в API; DEFAULT '' нужен, чтобы добавить NOT NULL
-- колонки к уже существующим строкам без ошибки. Непустые значения контролируются
-- валидацией роутов (POST/PATCH). Специализации хранятся строкой через запятую.
ALTER TABLE resume ADD COLUMN position TEXT NOT NULL DEFAULT '';
ALTER TABLE resume ADD COLUMN specializations TEXT NOT NULL DEFAULT '';
ALTER TABLE resume ADD COLUMN about TEXT NOT NULL DEFAULT '';
