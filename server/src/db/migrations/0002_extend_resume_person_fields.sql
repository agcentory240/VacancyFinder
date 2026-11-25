-- 0002_extend_resume_person_fields: персональные данные кандидата в резюме.
-- last_name и first_name обязательны в API; DEFAULT '' нужен, чтобы добавить NOT NULL
-- колонки к уже существующим строкам без ошибки. Непустые значения контролируются
-- валидацией роутов (POST/PATCH).
ALTER TABLE resume ADD COLUMN last_name TEXT NOT NULL DEFAULT '';
ALTER TABLE resume ADD COLUMN first_name TEXT NOT NULL DEFAULT '';
ALTER TABLE resume ADD COLUMN middle_name TEXT;
ALTER TABLE resume ADD COLUMN city TEXT;
ALTER TABLE resume ADD COLUMN age INTEGER CHECK (age IS NULL OR (age >= 0 AND age <= 120));
ALTER TABLE resume ADD COLUMN contact_whatsapp TEXT;
ALTER TABLE resume ADD COLUMN contact_telegram TEXT;
ALTER TABLE resume ADD COLUMN contact_email TEXT;
ALTER TABLE resume ADD COLUMN contact_phone TEXT;
ALTER TABLE resume ADD COLUMN contact_max TEXT;
