-- 0018_add_vacancy_user_fields: пользовательские поля вакансии.
-- url — ссылка на карточку вакансии hh.ru.
-- viewed — признак просмотра вакансии пользователем (0/1, по умолчанию 0).
-- status — решение пользователя по вакансии: NULL — не размечено,
--   'applied' («Откликнулись»), 'wrong_profile' («Не тот профиль»), 'ignored' («Не учитываем»).
ALTER TABLE vacancies ADD COLUMN url TEXT;
ALTER TABLE vacancies ADD COLUMN viewed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE vacancies ADD COLUMN status TEXT CHECK (
  status IS NULL OR status IN ('applied', 'wrong_profile', 'ignored')
);
