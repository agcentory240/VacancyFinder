# Модель данных (SQLite)

Источник истины для схемы — SQL-миграции в `server/src/db/migrations/` (пишутся вручную).
Этот документ описывает назначение таблиц, инварианты и правила изменения схемы. При
расхождении кода и документа документ правится в том же изменении.

---

## 1. Принципы

1. **SQLite в режиме WAL.** На старте: `PRAGMA journal_mode = WAL`,
   `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 5000`, `PRAGMA synchronous = NORMAL`.
2. **Суррогатные ключи.** Первичный ключ — `id INTEGER PRIMARY KEY AUTOINCREMENT`;
   внешние идентификаторы хранятся отдельно (`source` + `external_id`).
3. **Время — ISO-8601 UTC** в `TEXT` (`2026-01-31T09:15:00Z`). Всегда `Z`, без локальных зон.
4. **Деньги — целые числа** в минимальных единицах валюты (рубли без копеек для hh.ru),
   валюта в отдельной колонке (`currency`, ISO-4217).
5. **Структурированные поля** (навыки, списки регионов) — `TEXT` с JSON и проверкой
   при чтении. Не использовать SQLite JSON-операторы в критичных запросах без индексов.
6. **Мягкое удаление** только там, где нужна история (`resumes.is_active`).
   Вакансии не удаляются, а помечаются `is_archived`.
7. **Upsert, а не вставка.** Повторный парсинг обновляет запись по `(source, external_id)`.

---

## 2. Схема

```mermaid
erDiagram
    resume ||--o{ resume_languages : "языки"
    resume ||--o{ resume_educations : "образование"
    resume ||--o{ resume_courses : "курсы"
    resume ||--o{ resume_projects : "проекты"
    resume ||--o{ resume_experiences : "опыт работы"
    resume ||--o{ resume_skills : "навыки"
    resume ||--o{ resume_search_phrases : "поисковые фразы"
    resume ||--o{ resume_stop_words : "стоп-слова"
    resumes ||--|| resume_profiles : "профиль"
    resumes ||--o{ matches : ""
    search_profiles ||--o{ jobs : "запускает"
    search_profiles ||--o{ search_profile_vacancies : ""
    vacancies ||--o{ search_profile_vacancies : ""
    vacancies ||--o{ matches : ""
    matches ||--o{ match_decisions : ""
    jobs ||--o{ search_profile_vacancies : "первым увидел"
```

### 2.1 `resumes` — резюме пользователя

| Колонка | Тип | Ограничения | Описание |
| --- | --- | --- | --- |
| `id` | INTEGER | PK | |
| `title` | TEXT | NOT NULL | Внутреннее название («Backend Node.js») |
| `source` | TEXT | NOT NULL, CHECK IN (`hh`, `manual`, `file`) | Откуда резюме |
| `external_resume_id` | TEXT | NULL, UNIQUE вместе с `source` | Идентификатор резюме на hh.ru |
| `raw_text` | TEXT | NULL | Исходный текст резюме (личные данные) |
| `is_active` | INTEGER | NOT NULL DEFAULT 1 | Участвует ли в матчинге |
| `created_at` | TEXT | NOT NULL | |
| `updated_at` | TEXT | NOT NULL | |

#### 2.1.1 Фактическая схема (реализовано)

На текущем этапе в БД создана упрощённая таблица `resume` (миграции
`server/src/db/migrations/0001_create_resume.sql`,
`server/src/db/migrations/0002_extend_resume_person_fields.sql`). Отличается от целевой
модели выше: другие имя таблицы и состав колонок.

| Колонка | Тип | Ограничения | Описание |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `name` | TEXT | NOT NULL | Название резюме |
| `last_name` | TEXT | NOT NULL DEFAULT '' | Фамилия кандидата, обязательна при создании |
| `first_name` | TEXT | NOT NULL DEFAULT '' | Имя кандидата, обязательно при создании |
| `middle_name` | TEXT | NULL | Отчество |
| `position` | TEXT | NOT NULL DEFAULT '' | Должность кандидата, обязательна при создании |
| `specializations` | TEXT | NOT NULL DEFAULT '' | Специализации одной строкой через запятую, обязательны при создании |
| `about` | TEXT | NOT NULL DEFAULT '' | Текст блока «Обо мне», обязателен при создании |
| `city` | TEXT | NULL | Город |
| `age` | INTEGER | NULL, CHECK 0..120 | Возраст |
| `contact_whatsapp` | TEXT | NULL | Контакт WhatsApp |
| `contact_telegram` | TEXT | NULL | Контакт Telegram |
| `contact_email` | TEXT | NULL | Контакт «Почта» |
| `contact_phone` | TEXT | NULL | Контакт «Телефон» |
| `contact_max` | TEXT | NULL | Контакт MAX |
| `archive` | INTEGER | NOT NULL DEFAULT 0, CHECK IN (0, 1) | Признак архива, в API — `boolean` |
| `hh_search_query` | TEXT | NULL | Готовый поисковый URL hh.ru: пользователь настраивает фильтры на сайте и вставляет ссылку |

`last_name`, `first_name`, `position`, `specializations` и `about` добавлены как
`NOT NULL DEFAULT ''` ради совместимости с существующими строками; требование непустых
значений обеспечивается валидацией API.

Карточка резюме в API (список и детальный ответ):

```json
{
  "id": 1,
  "name": "Backend Node.js",
  "lastName": "Иванов",
  "firstName": "Иван",
  "middleName": "Иванович",
  "position": "Backend-разработчик",
  "specializations": "Node.js, TypeScript, PostgreSQL",
  "about": "Опыт разработки серверных приложений более 5 лет.",
  "city": "Москва",
  "age": 32,
  "contactWhatsapp": "+7 900 000-00-00",
  "contactTelegram": "@ivan",
  "contactEmail": "ivan@example.com",
  "contactPhone": "+7 900 000-00-01",
  "contactMax": "ivan_max",
  "archive": false,
  "hhSearchQuery": "https://hh.ru/search/vacancy?text=backend&area=1",
  "searchPhrases": ["backend разработчик", "node.js"]
}
```

`searchPhrases` — поисковые фразы из `resume_search_phrases` в порядке добавления,
подтягиваются в карточку одним батч-запросом на список. Пустой массив означает,
что поиск для резюме не настроен.

`GET /resume` → массив таких карточек, сортировка по `id DESC`.
Параметр `with_archive=true` (или `1`) возвращает и активные, и архивные записи;
без него — только активные (`archive = 0`).
`GET /resume/:id` → карточка или `404` `{ ok: false, error }`.

`POST /resume` — создание. Обязательные поля: `name`, `lastName`, `firstName`,
`position`, `specializations`, `about`.
Опциональные: `middleName`, `city`, `age`, `contactWhatsapp`, `contactTelegram`,
`contactEmail`, `contactPhone`, `contactMax`, `hhSearchQuery` — пустая строка сохраняется как `null`,
`age` — целое число `0..120` или `null`. Текстовые значения обрезаются по краям.
Ответ `201` и созданная карточка; ошибки валидации — `400` `{ ok: false, error }`.

`PATCH /resume/:id` — частичное обновление. Принимаются любые из полей
`name`, `lastName`, `firstName`, `position`, `specializations`, `about`, `middleName`,
`city`, `age`, `contactWhatsapp`, `contactTelegram`, `contactEmail`, `contactPhone`,
`contactMax`, `hhSearchQuery`, `archive`; передаются **только изменённые поля**, отсутствующие
не изменяются. `lastName`, `firstName`, `position`, `specializations` и `about`
нельзя очистить (пустое значение → `400`); для очистки опционального текстового поля
передаётся `null` или пустая строка, для `age` — `null`.
`hhSearchQuery` — до 4000 символов (превышение → `400`), хранится как есть после `trim`
(пустая строка → `null`).
Пустой набор полей, неверные типы, `age` вне `0..120` или не-boolean `archive` дают `400`;
отсутствующая запись — `404`. Успех — `200` и обновлённая карточка.

`POST /dublicate-resume/:id` — полное клонирование резюме в одной транзакции:
создаётся новая запись `resume` и копируются все связанные записи `resume_languages`,
`resume_educations`, `resume_courses`, `resume_skills`, `resume_search_phrases`,
`resume_stop_words`, `resume_projects`, `resume_experiences`, а также поле
`hh_search_query`. К названию добавляется суффикс `(Копия от ДД.ММ.ГГГГ ЧЧ:ММ)`,
копия всегда активна (`archive = 0`). Ответ `201` и карточка копии;
отсутствующее исходное резюме — `404`.

При переходе к целевой модели `resumes`/`resume_profiles` таблица `resume` расширяется
новыми миграциями (переименование и перенос данных — отдельными шагами).

#### 2.1.2 `resume_languages` — языки резюме (реализовано)

Миграции `server/src/db/migrations/0003_create_resume_languages.sql`,
`0004_add_native_language_level.sql` (добавлен уровень `NATIVE`; таблица пересоздана,
так как SQLite не меняет CHECK через `ALTER`).

| Колонка | Тип | Ограничения | Описание |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `resume_id` | INTEGER | NOT NULL, FK → `resume.id` ON DELETE CASCADE | Резюме-владелец |
| `language` | TEXT | NOT NULL | Название языка («Английский») |
| `level` | TEXT | NOT NULL, CHECK IN (`A1`, `A2`, `B1`, `B2`, `C1`, `C2`, `NATIVE`) | Уровень по CEFR или «родной язык» |
| `created_at` | TEXT | NOT NULL | ISO-8601 UTC |

Инварианты: `UNIQUE (resume_id, language)` — один язык в резюме только один раз
(повторное добавление обновляет уровень); индекс `ix_resume_languages_resume (resume_id)`.

Расшифровка уровней хранится не в БД, а в контракте `shared/` —
`RESUME_LANGUAGE_LEVELS` (код, подпись, описание для интерфейса). В БД только код.

API:

| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/resume/:resume_id/languages` | Список языков резюме |
| POST | `/resume/:resume_id/languages` | Добавить язык `{ language, level }`, upsert по языку |
| PUT | `/resume/:resume_id/languages` | Заменить список целиком `{ languages: [...] }` (транзакция) |
| DELETE | `/resume/:resume_id/languages` | Удалить все языки, ответ `{ ok: true, removed }` |
| DELETE | `/resume/:resume_id/languages/:language_id` | Удалить один язык |

Элемент ответа: `{ id, resumeId, language, level }`. Ошибки: `400` — неверный уровень/пустой
язык/дубликат языка в `PUT`; `404` — нет резюме или языка.

#### 2.1.3 `resume_educations` — образование резюме (реализовано)

Миграция `server/src/db/migrations/0005_create_resume_educations.sql`.

| Колонка | Тип | Ограничения | Описание |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `resume_id` | INTEGER | NOT NULL, FK → `resume.id` ON DELETE CASCADE | Резюме-владелец |
| `name` | TEXT | NOT NULL | Название учебного заведения (обязательно) |
| `specialty` | TEXT | NOT NULL | Специальность (обязательна) |
| `level` | TEXT | NOT NULL, CHECK IN (`SECONDARY`, `SECONDARY_SPECIAL`, `INCOMPLETE_HIGHER`, `HIGHER`, `BACHELOR`, `MASTER`) | Уровень образования |
| `graduation_year` | INTEGER | NULL, CHECK 1900..2100 | Год окончания, необязателен |
| `created_at` | TEXT | NOT NULL | ISO-8601 UTC |

Инварианты: уникальности нет — у резюме может быть несколько записей об образовании;
индекс `ix_resume_educations_resume (resume_id)`.

Подписи уровней хранятся не в БД, а в контракте `shared/` — `RESUME_EDUCATION_LEVELS`
(`SECONDARY` — Среднее, `SECONDARY_SPECIAL` — Среднее специальное,
`INCOMPLETE_HIGHER` — Неоконченное высшее, `HIGHER` — Высшее, `BACHELOR` — Бакалавр,
`MASTER` — Магистр). В БД только код.

API:

| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/resume/:resume_id/educations` | Список образования резюме |
| POST | `/resume/:resume_id/educations` | Добавить запись `{ name, specialty, level, graduationYear? }` |
| PUT | `/resume/:resume_id/educations` | Заменить список целиком `{ educations: [...] }` (транзакция) |
| DELETE | `/resume/:resume_id/educations` | Удалить всё образование, ответ `{ ok: true, removed }` |
| DELETE | `/resume/:resume_id/educations/:education_id` | Удалить одну запись |

Элемент ответа: `{ id, resumeId, name, specialty, level, graduationYear }`.
Ошибки: `400` — пустое название/специальность, неверный уровень, год вне `1900..2100`;
`404` — нет резюме или записи.

#### 2.1.4 `resume_courses` — повышение квалификации и курсы (реализовано)

Миграция `server/src/db/migrations/0006_create_resume_courses.sql`.

| Колонка | Тип | Ограничения | Описание |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `resume_id` | INTEGER | NOT NULL, FK → `resume.id` ON DELETE CASCADE | Резюме-владелец |
| `name` | TEXT | NOT NULL | Название курса (обязательно) |
| `organization` | TEXT | NULL | Проводившая организация |
| `specialty` | TEXT | NULL | Специализация |
| `graduation_year` | INTEGER | NULL, CHECK 1900..2100 | Год окончания |
| `created_at` | TEXT | NOT NULL | ISO-8601 UTC |

Инварианты: уникальности нет — у резюме может быть несколько курсов;
индекс `ix_resume_courses_resume (resume_id)`.

API:

| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/resume/:resume_id/courses` | Список курсов резюме |
| POST | `/resume/:resume_id/courses` | Добавить курс `{ name, organization?, specialty?, graduationYear? }` |
| PUT | `/resume/:resume_id/courses` | Заменить список целиком `{ courses: [...] }` (транзакция) |
| DELETE | `/resume/:resume_id/courses` | Удалить все курсы, ответ `{ ok: true, removed }` |
| DELETE | `/resume/:resume_id/courses/:course_id` | Удалить один курс |

Элемент ответа: `{ id, resumeId, name, organization, specialty, graduationYear }`.
Ошибки: `400` — пустое название, не-строка в необязательных полях, год вне `1900..2100`;
`404` — нет резюме или курса.

#### 2.1.5 `resume_projects` — проекты резюме (реализовано)

Миграции `server/src/db/migrations/0008_create_resume_projects.sql`,
`0009_add_resume_projects_ai_description.sql` (добавлено поле `ai_description`).

| Колонка | Тип | Ограничения | Описание |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `resume_id` | INTEGER | NOT NULL, FK → `resume.id` ON DELETE CASCADE | Резюме-владелец |
| `name` | TEXT | NOT NULL | Название проекта (обязательно) |
| `url` | TEXT | NULL | Ссылка на проект или репозиторий |
| `description` | TEXT | NOT NULL | Описание проекта (обязательно) |
| `stack` | TEXT | NULL | Использованный стек |
| `role` | TEXT | NULL | Роль в проекте |
| `ai_description` | TEXT | NULL | Описание проекта для ИИ: README, архитектура, инструкции. Используется только для генерации сопроводительных писем, в интерфейсе не выводится |
| `created_at` | TEXT | NOT NULL | ISO-8601 UTC |

Инварианты: уникальности нет — у резюме может быть несколько проектов;
индекс `ix_resume_projects_resume (resume_id)`. Ограничения длины (валидация API):
название — 200 символов, ссылка — 2000, описание/стек/роль — 5000,
`aiDescription` — 20000; не более 100 проектов в резюме при замене списка целиком.

API:

| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/resume/:resume_id/projects` | Список проектов резюме |
| POST | `/resume/:resume_id/projects` | Добавить проект `{ name, description, url?, stack?, role?, aiDescription? }` |
| PUT | `/resume/:resume_id/projects` | Заменить список целиком `{ projects: [...] }` (транзакция) |
| DELETE | `/resume/:resume_id/projects` | Удалить все проекты, ответ `{ ok: true, removed }` |
| DELETE | `/resume/:resume_id/projects/:project_id` | Удалить один проект |

Элемент ответа: `{ id, resumeId, name, url, description, stack, role, aiDescription }`.
Ошибки: `400` — пустое название или описание, не-строка в необязательных полях,
превышение длины; `404` — нет резюме или проекта.

#### 2.1.6 `resume_experiences` — опыт работы резюме (реализовано)

Миграция `server/src/db/migrations/0010_create_resume_experiences.sql`.

| Колонка | Тип | Ограничения | Описание |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `resume_id` | INTEGER | NOT NULL, FK → `resume.id` ON DELETE CASCADE | Резюме-владелец |
| `position` | INTEGER | NOT NULL, CHECK ≥ 1 | Порядковый номер позиции; список всегда сортируется по нему |
| `company` | TEXT | NOT NULL | Компания (обязательно) |
| `title` | TEXT | NOT NULL | Должность или профессия (обязательно) |
| `start_month` | INTEGER | NOT NULL, CHECK 1..12 | Месяц начала работы |
| `start_year` | INTEGER | NOT NULL, CHECK 1900..2100 | Год начала работы |
| `end_month` | INTEGER | NULL, CHECK 1..12 | Месяц окончания (необязательно) |
| `end_year` | INTEGER | NULL, CHECK 1900..2100 | Год окончания (необязательно) |
| `responsibilities` | TEXT | NOT NULL | Обязанности (обязательно) |
| `achievements` | TEXT | NULL | Достижения |
| `ai_description` | TEXT | NULL | Дополнительная информация для ИИ: учитывается только при генерации сопроводительных писем, в интерфейсе не выводится |
| `stack` | TEXT | NULL | Использованный стек |
| `created_at` | TEXT | NOT NULL | ISO-8601 UTC |

Инварианты: уникальности нет — у резюме может быть несколько мест работы;
индекс `ix_resume_experiences_resume (resume_id, position)`; чтение всегда
упорядочено `position ASC, id ASC`. Ограничения длины (валидация API): компания
и должность — 200 символов, обязанности/достижения/стек — 5000, `aiDescription` — 20000;
не более 100 записей в резюме при замене списка целиком.

API:

| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/resume/:resume_id/experiences` | Список опыта работы (отсортирован по позиции) |
| POST | `/resume/:resume_id/experiences` | Добавить запись `{ position, company, title, startMonth, startYear, responsibilities, endMonth?, endYear?, achievements?, aiDescription?, stack? }` |
| PUT | `/resume/:resume_id/experiences` | Заменить список целиком `{ experiences: [...] }` (транзакция) |
| DELETE | `/resume/:resume_id/experiences` | Удалить весь опыт, ответ `{ ok: true, removed }` |
| DELETE | `/resume/:resume_id/experiences/:experience_id` | Удалить одну запись |

Элемент ответа: `{ id, resumeId, position, company, title, startMonth, startYear, endMonth, endYear, responsibilities, achievements, aiDescription, stack }`.
Ошибки: `400` — позиция не целое ≥ 1, пустые обязательные поля, месяц вне `1..12`,
год вне `1900..2100`, превышение длины; `404` — нет резюме или записи.

#### 2.1.7 `resume_skills` — навыки резюме (реализовано)

Миграция `server/src/db/migrations/0007_create_resume_skills.sql`.

| Колонка | Тип | Ограничения | Описание |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `resume_id` | INTEGER | NOT NULL, FK → `resume.id` ON DELETE CASCADE | Резюме-владелец |
| `name` | TEXT | NOT NULL | Название навыка (обязательно) |
| `created_at` | TEXT | NOT NULL | ISO-8601 UTC |

Инварианты: `UNIQUE (resume_id, name)` — один навык в резюме только один раз
(повторное добавление не создаёт дубликат и возвращает существующую запись);
индекс `ix_resume_skills_resume (resume_id)`. Длина названия — до 100 символов
(валидация API), не более 200 навыков в резюме при замене списка целиком.

API:

| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/resume/:resume_id/skills` | Список навыков резюме |
| POST | `/resume/:resume_id/skills` | Добавить навык `{ name }`, upsert по имени |
| POST | `/resume/:resume_id/skills/ai-suggest` | Определение навыков из резюме через DeepSeek; возвращает `{ ok: true, resumeId, skills: [{ name }] }`, ничего не сохраняет |
| PUT | `/resume/:resume_id/skills` | Заменить список целиком `{ skills: [...] }` (транзакция) |
| DELETE | `/resume/:resume_id/skills` | Удалить все навыки, ответ `{ ok: true, removed }` |
| DELETE | `/resume/:resume_id/skills/:skill_id` | Удалить один навык |

Элемент ответа: `{ id, resumeId, name }`. Ошибки: `400` — пустое название,
название длиннее 100 символов, дубликат навыка (без учёта регистра) в `PUT`;
`404` — нет резюме или навыка.

`ai-suggest` собирает контекст резюме (специализации, «О себе», текущие навыки,
опыт с обязанностями/достижениями/стеком/`aiDescription`, проекты, образование,
курсы) и просит модель вернуть JSON `{ "skills": [ ... ] }`. Ответ валидируется:
только строки, без дублей (регистронезависимо), не длиннее 100 символов, не более 50.
Коды ошибок ИИ: `503` — не задан `DEEPSEEK_API_KEY`, `429` — лимит, `504` — таймаут,
`502` — прочие сбои/невалидный ответ модели.

#### 2.1.8 `resume_search_phrases` — поисковые фразы резюме (реализовано)

Миграция `server/src/db/migrations/0013_create_resume_search_phrases.sql`.
По этим фразам выполняется поиск вакансий на hh.ru.

| Колонка | Тип | Ограничения | Описание |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `resume_id` | INTEGER | NOT NULL, FK → `resume.id` ON DELETE CASCADE | Резюме-владелец |
| `phrase` | TEXT | NOT NULL | Поисковая фраза |
| `created_at` | TEXT | NOT NULL | ISO-8601 UTC |

Инварианты: `UNIQUE (resume_id, phrase)` — фраза не дублируется в рамках резюме
(повторное добавление возвращает существующую запись); индекс
`ix_resume_search_phrases_resume (resume_id)`. Длина фразы — до 300 символов,
не более 100 фраз в резюме при замене списка целиком (валидация API).

API:

| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/resume/:resume_id/search-phrases` | Список поисковых фраз резюме |
| POST | `/resume/:resume_id/search-phrases` | Добавить фразу `{ phrase }`, upsert по фразе |
| PUT | `/resume/:resume_id/search-phrases` | Заменить список целиком `{ phrases: [...] }` (транзакция) |
| DELETE | `/resume/:resume_id/search-phrases` | Удалить все фразы, ответ `{ ok: true, removed }` |
| DELETE | `/resume/:resume_id/search-phrases/:phrase_id` | Удалить одну фразу |

Элемент ответа: `{ id, resumeId, phrase }`. Ошибки: `400` — пустая фраза,
фраза длиннее 300 символов, дубликат фразы (без учёта регистра) в `PUT`;
`404` — нет резюме или фразы.

#### 2.1.9 `resume_stop_words` — стоп-слова резюме (реализовано)

Миграция `server/src/db/migrations/0014_create_resume_stop_words.sql`.
Вакансия, в названии которой встречается стоп-слово, признаётся негодной к рассмотрению.

| Колонка | Тип | Ограничения | Описание |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `resume_id` | INTEGER | NOT NULL, FK → `resume.id` ON DELETE CASCADE | Резюме-владелец |
| `word` | TEXT | NOT NULL | Стоп-слово |
| `created_at` | TEXT | NOT NULL | ISO-8601 UTC |

Инварианты: `UNIQUE (resume_id, word)` — слово не дублируется в рамках резюме
(повторное добавление возвращает существующую запись); индекс
`ix_resume_stop_words_resume (resume_id)`. Длина слова — до 100 символов,
не более 200 стоп-слов в резюме при замене списка целиком (валидация API).

API:

| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/resume/:resume_id/stop-words` | Список стоп-слов резюме |
| POST | `/resume/:resume_id/stop-words` | Добавить слово `{ word }`, upsert по слову |
| PUT | `/resume/:resume_id/stop-words` | Заменить список целиком `{ words: [...] }` (транзакция) |
| DELETE | `/resume/:resume_id/stop-words` | Удалить все стоп-слова, ответ `{ ok: true, removed }` |
| DELETE | `/resume/:resume_id/stop-words/:word_id` | Удалить одно стоп-слово |

Элемент ответа: `{ id, resumeId, word }`. Ошибки: `400` — пустое слово,
слово длиннее 100 символов, дубликат слова (без учёта регистра) в `PUT`;
`404` — нет резюме или слова.

### 2.2 `resume_profiles` — формализованный профиль резюме

| Колонка | Тип | Описание |
| --- | --- | --- |
| `resume_id` | INTEGER | PK, FK → `resumes.id` ON DELETE CASCADE |
| `target_titles` | TEXT (JSON) | Целевые названия должностей |
| `skills` | TEXT (JSON) | Массив навыков (нормализованный регистр) |
| `grade` | TEXT | `intern` / `junior` / `middle` / `senior` / `lead` |
| `min_salary` | INTEGER | Ожидание по нижней границе, NULL — не задано |
| `currency` | TEXT | ISO-4217, по умолчанию `RUB` |
| `remote_only` | INTEGER | 0/1 |
| `locations` | TEXT (JSON) | Желаемые города/регионы (id hh.ru) |
| `excluded_keywords` | TEXT (JSON) | Стоп-слова («1С», «продажи») |
| `updated_at` | TEXT | |

### 2.3 `search_profiles` — поисковые профили hh.ru

| Колонка | Тип | Описание |
| --- | --- | --- |
| `id` | INTEGER PK | |
| `name` | TEXT NOT NULL | Человекочитаемое имя профиля |
| `query` | TEXT | Поисковая фраза (`text` в API hh.ru) |
| `area_ids` | TEXT (JSON) | Массив id регионов |
| `professional_role_ids` | TEXT (JSON) | Массив id профролей |
| `experience` | TEXT (JSON) | Массив значений `experience` |
| `schedule` | TEXT (JSON) | Формат занятости/графика |
| `salary_from` | INTEGER | Нижняя граница ЗП для фильтра |
| `salary_to` | INTEGER | Верхняя граница, NULL — нет |
| `currency` | TEXT | ISO-4217 |
| `only_with_salary` | INTEGER | 0/1 |
| `per_page` | INTEGER NOT NULL DEFAULT 100 | Максимум 100 |
| `max_pages` | INTEGER NOT NULL DEFAULT 20 | Глубина обхода |
| `is_active` | INTEGER NOT NULL DEFAULT 1 | |
| `cron` | TEXT | Расписание (NULL — только вручную) |
| `last_run_at` | TEXT | |
| `created_at` / `updated_at` | TEXT | |

### 2.4 `vacancies` — вакансии hh.ru (реализовано)

Миграции: `server/src/db/migrations/0017_create_vacancies.sql`,
`server/src/db/migrations/0018_add_vacancy_user_fields.sql`,
`server/src/db/migrations/0019_extend_vacancy_status_rejected.sql`,
`server/src/db/migrations/0020_add_vacancy_ai_filter.sql`,
`server/src/db/migrations/0021_add_vacancy_parsed_at.sql`,
`server/src/db/migrations/0023_add_vacancy_ai_analysis.sql`,
`server/src/db/migrations/0025_add_vacancy_response_text.sql`.

| Колонка | Тип | Описание |
| --- | --- | --- |
| `id` | TEXT PK | id вакансии на hh.ru (из ссылки на карточку) |
| `source` | TEXT NOT NULL DEFAULT `'hh'` | Источник вакансии |
| `name` | TEXT NOT NULL | Название вакансии |
| `company` | TEXT | Компания |
| `description` | TEXT | Описание из снаппетов выдачи |
| `vacancy_full_text` | TEXT | Полный текст вакансии; заполняется отдельным проходом |
| `url` | TEXT | Абсолютный URL карточки вакансии hh.ru; NULL — ссылку извлечь не удалось |
| `viewed` | INTEGER NOT NULL DEFAULT 0 | 0/1 — вакансия просмотрена пользователем |
| `status` | TEXT | Решение пользователя: `applied` («Откликнулись»), `wrong_profile` («Не тот профиль»), `ignored` («Не учитываем»), `rejected` («Отклонено»); NULL — не размечено |
| `response_text` | TEXT NOT NULL DEFAULT `''` | Текст отклика по вакансии; пустая строка — отклик не составлен. При пометке «откликнувшимся» без отклика записывается `Помечен откликнувшимся без отклика` |
| `ai_filtered` | INTEGER NOT NULL DEFAULT 0 | 0/1 — вакансия уже проверена ИИ-фильтром по стоп-словам (повторно не проверяется) |
| `ai_reason_first` | TEXT | Очень краткая причина вердикта ИИ; NULL — ещё не проверялась |
| `ai_score` | INTEGER | Процент соответствия из детального анализа, 0..100; NULL — анализ не выполнялся |
| `ai_analysis` | TEXT | Текст детального анализа с рекомендациями; NULL — анализ не выполнялся |
| `ai_analyzed` | INTEGER NOT NULL DEFAULT 0 | 0/1 — вакансия прошла детальный ИИ-анализ (повторно не анализируется) |
| `responded` | INTEGER NOT NULL DEFAULT 0 | 0/1 — на странице вакансии найден признак «Вы откликнулись» |
| `parsed_at` | TEXT NOT NULL DEFAULT `''` | Время последней фиксации вакансии парсером (ISO-8601 UTC); у записей до миграции 0021 — пустая строка |

Инварианты: `id` уникален — одна запись на вакансию hh.ru; `viewed IN (0, 1)`;
`ai_filtered IN (0, 1)`; `ai_analyzed IN (0, 1)`; `responded IN (0, 1)`;
`ai_score IS NULL OR ai_score BETWEEN 0 AND 100`;
`status IS NULL OR status IN ('applied', 'wrong_profile', 'ignored', 'rejected')` (проверяется CHECK).

Вакансии записываются в таблицу при сборе задачи `vacancy_search`. Если вакансия уже есть
в JSON-артефакте резюме или в таблице `vacancies`, она пропускается: файл не перезаписывается,
повторный upsert не выполняется. Для новых карточек сервис делает upsert по `id`; дубликаты
не создаются. `parsed_at` заполняется при первой записи вакансии и используется для сортировки
списка «свежие сверху»; индекс `ix_vacancies_parsed_at (parsed_at DESC, id DESC)`.

Файлы найденных вакансий дополнительно хранятся вне SQLite:
`resume/<resume_id>/vacancies/hh.ru/<id>.json`.
Таблица `vacancies` не содержит `resume_id`, поэтому связь «резюме ↔ вакансия» определяется
через артефакты профиля: имя файла равно `id` вакансии.

ИИ-фильтрация по стоп-словам (сервис `server/src/services/vacancy-ai-filter.service.ts`)
выполняется в той же задаче сразу после обхода выдачи, если у резюме есть стоп-слова:

- кандидаты — вакансии из `vacancies` с `ai_filtered = 0`, чьи `id` присутствуют среди
  JSON-артефактов резюме;
- вакансии отправляются в DeepSeek пачками по 50 (название, компания, описание или
  `vacancy_full_text`, обрезанное до 1200 символов);
- по каждой вакансии модель возвращает `{ id, rejected, reason }`;
- для всех проверенных ставится `ai_filtered = 1` и `ai_reason_first = reason`;
- отклонённая вакансия получает `status = 'rejected'` и `viewed = 1`, но только если
  пользователь ещё не выставил решение вручную (`status IS NULL`);
- сбой ИИ не отменяет собранные данные: задача завершается `partial`, счётчики
  `aiChecked` / `aiRejected` / `aiErrors` пишутся в `jobs.stats`.

Ручной проход (`POST /api/vacancies/ai-filter`, задача `vacancy_ai_filter`) фильтрует все
вакансии с `viewed = 0` по стоп-словам всех активных резюме; `ai_filtered` не учитывается,
поэтому уже проверенные вакансии прогоняются повторно. Профили и стоп-слова передаются
модели одним блоком, правила записи вердиктов те же.

Детальный анализ (`POST /api/vacancies/ai-analysis`, задача `vacancy_ai_analysis`):

- автоматически в задаче `vacancy_search` берутся только вакансии этого резюме
  (id из JSON-артефактов), прошедшие предварительный фильтр (`ai_filtered = 1`)
  и оставшиеся со `status IS NULL`; ручной запуск берёт все `status IS NULL`;
- дополнительно требуется `ai_analyzed = 0`;
- для вакансий с пустым `vacancy_full_text` открывается карточка hh.ru в браузере резюме:
  текст блока `.vacancy-description` очищается от HTML и пробелов, пишется в
  `vacancy_full_text` и в JSON-артефакт `resume/<resume_id>/vacancies/hh.ru/<id>.json`;
  там же фиксируется признак «Вы откликнулись» (`responded`);
- вакансии с полным текстом отправляются в DeepSeek Flash пачками по 5;
- результат: `ai_score` (0..100), `ai_analysis` (текст с рекомендациями), `ai_analyzed = 1`;
- категоричное требование навыка, которого нет у кандидата ни в резюме, ни в дополнительных
  блоках (`aiDescription`), даёт `ai_score = 0`.

API списка и очистки:

| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/vacancies` | Страница списка найденных вакансий: свежие сверху (`parsed_at DESC, id DESC`). Параметры `limit` (1..200, по умолчанию 50), `cursor` (`<parsed_at>|<id>` из `nextCursor` предыдущего ответа), необязательные `resume_id` — ограничивает выборку вакансиями указанного резюме (связь через JSON-артефакты профиля) — `min_score` (0..100) — только вакансии с `ai_score` не ниже значения (вакансии без оценки отбрасываются) — `include_rejected` (`true` по умолчанию; `false` — исключить вакансии со статусом `rejected`) — `unmarked_only` (`false` по умолчанию; `true` — только вакансии без статуса) — `status` (`applied`/`wrong_profile`/`ignored`/`rejected`) — только вакансии с этим статусом. Фильтров по просмотру нет. Ответ `{ ok: true, items, total, nextCursor }`, где элемент — `{ id, name, company, description, url, status, responseText, aiReason, aiScore, aiAnalysis, parsedAt }`, `total` — количество вакансий с учётом фильтров, `nextCursor = null` — данных больше нет. Ошибки: `400` — неверные `limit`/`cursor`/`resume_id`/`min_score`/`include_rejected`/`unmarked_only`/`status`; `404` — резюме не найдено. |
| PATCH | `/vacancies/:vacancy_id` | Сохраняет решение пользователя по вакансии. Тело `{ status, viewed?, response_text? }`, где `status` — `applied` / `wrong_profile` / `ignored` / `rejected`, `viewed` по умолчанию `true`, `response_text` — новый текст отклика (не передан — текст не меняется, строка — обязана быть строкой). Ответ `{ ok: true }`; неизвестная вакансия — `404`; `response_text` не строка — `400`. |
| DELETE | `/vacancies/:vacancy_id` | Удаляет одну вакансию: JSON-артефакты `resume/<resume_id>/vacancies/hh.ru/<id>.json` во всех профилях резюме и запись таблицы `vacancies`. Ответ `{ ok: true, removedFiles, removedVacancies }`. |
| DELETE | `/vacancies/resume/:resume_id` | Удаляет JSON-файлы каталога `vacancies`, записи `vacancies` с этими `id` и все задачи очереди по резюме. Ответ `{ ok: true, removedFiles, removedVacancies, removedJobs }`. Если по резюме выполняется задача (`running`) — `409`, ничего не удаляется. |

### 2.5 `search_profile_vacancies` — связь «профиль ↔ найденная вакансия»

| Колонка | Тип | Описание |
| --- | --- | --- |
| `search_profile_id` | INTEGER | FK → `search_profiles.id` |
| `vacancy_id` | INTEGER | FK → `vacancies.id` |
| `first_seen_run_id` | INTEGER | FK → `jobs.id` |
| `last_seen_run_id` | INTEGER | FK → `jobs.id` |
| `first_seen_at` | TEXT | |

PK — составной `(search_profile_id, vacancy_id)`.

### 2.6 `matches` — результат отбора

| Колонка | Тип | Описание |
| --- | --- | --- |
| `id` | INTEGER PK | |
| `resume_id` | INTEGER NOT NULL | FK → `resumes.id` |
| `vacancy_id` | INTEGER NOT NULL | FK → `vacancies.id` |
| `score` | INTEGER NOT NULL | 0–100 |
| `reasons` | TEXT (JSON) | Массив `{ code, weight, passed, detail }` |
| `status` | TEXT NOT NULL DEFAULT `new` | `new` / `approved` / `rejected` / `postponed` / `applied` |
| `computed_at` | TEXT NOT NULL | |
| `updated_at` | TEXT NOT NULL | |

Инвариант: `UNIQUE (resume_id, vacancy_id)`, `score BETWEEN 0 AND 100`.

### 2.7 `match_decisions` — журнал решений пользователя

| Колонка | Тип | Описание |
| --- | --- | --- |
| `id` | INTEGER PK | |
| `match_id` | INTEGER NOT NULL | FK → `matches.id` ON DELETE CASCADE |
| `decision` | TEXT NOT NULL | `approved` / `rejected` / `postponed` / `applied` |
| `comment` | TEXT | Причина/заметка |
| `created_at` | TEXT NOT NULL | |

Журнал только дополняется — записи не изменяются.

### 2.8 `jobs` — очередь задач (реализовано)

Миграции `server/src/db/migrations/0015_create_jobs.sql`,
`server/src/db/migrations/0016_add_jobs_parse_progress.sql` (постраничный прогресс
обхода поисковых фраз), `server/src/db/migrations/0022_extend_jobs_type_ai_filter.sql`
(пересоздание таблицы с типом `vacancy_ai_filter`). Задача описывает длительную операцию
(поиск вакансий по резюме или ручную ИИ-фильтрацию непросмотренных вакансий). API ставит
задачу в очередь и возвращает `jobId`; панель опрашивает статус (`polling`), а не держит
HTTP-запрос.

| Колонка | Тип | Ограничения | Описание |
| --- | --- | --- | --- |
| `id` | INTEGER | PK AUTOINCREMENT | |
| `type` | TEXT | NOT NULL, CHECK IN (`vacancy_search`, `vacancy_ai_filter`, `vacancy_ai_analysis`) | Тип задачи |
| `status` | TEXT | NOT NULL DEFAULT `queued`, CHECK IN (`queued`, `running`, `succeeded`, `partial`, `failed`, `cancelled`) | Статус задачи |
| `resume_id` | INTEGER | NULL, FK → `resume.id` ON DELETE CASCADE | Резюме, по которому идёт поиск |
| `search_period` | INTEGER | NULL, CHECK IN (7, 3, 1, 0) | Период поиска (дни; 0 — всё время) |
| `progress` | INTEGER | NOT NULL DEFAULT 0, CHECK 0..100 | Прогресс в процентах |
| `current_phrase` | TEXT | NULL | Поисковая фраза, обрабатываемая сейчас |
| `total_pages` | INTEGER | NULL | Всего страниц выдачи по текущей фразе |
| `processed_pages` | INTEGER | NOT NULL DEFAULT 0 | Обработано страниц текущей фразы |
| `stats` | TEXT (JSON) | NULL | `{ requests, pages, inserted, updated, skipped, errors }` |
| `error_message` | TEXT | NULL | Причина ошибки/отмены |
| `created_at` | TEXT | NOT NULL | ISO-8601 UTC |
| `started_at` | TEXT | NULL | |
| `finished_at` | TEXT | NULL | |

Инварианты: не более одной задачи в статусе `queued`/`running` одновременно.
Удалять через API можно задачу любого статуса (включая `running` и завершённые):
запись удаляется сразу, выполняющийся обработчик после этого работает без записи
(обновления прогресса/статуса становятся no-op). Отменить можно только
задачу в статусе `queued`: она получает `cancelled`, `finished_at` и
`error_message = 'Отменено пользователем'`; для остальных статусов — `409`.
При очистке вакансий резюме (`DELETE /vacancies/resume/:resume_id`, раздел 2.4) удаляются
все задачи этого резюме, кроме `running`; при наличии `running` очистка запрещена.

API:

| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/jobs` | Список задач, сортировка `id DESC` |
| GET | `/jobs/:job_id` | Статус, прогресс, ошибка задачи |
| POST | `/jobs/:job_id/cancel` | Отмена незапущенной задачи (`queued`), ответ `{ ok: true, job }`; иначе `409` |
| DELETE | `/jobs/:job_id` | Удаление задачи любого статуса, ответ `{ ok: true, removed }`; отсутствующая → `404` |

Элемент ответа: `{ id, type, status, resumeId, searchPeriod, progress, currentPhrase, totalPages, processedPages, stats, errorMessage, createdAt, startedAt, finishedAt }`.
Ошибки: `400` — неверное тело запроса; `404` — задача не найдена; `409` — задачу
нельзя отменить (статус не `queued`).

### 2.9 `settings` — настройки приложения

| Колонка | Тип | Описание |
| --- | --- | --- |
| `key` | TEXT PK | Например, `matching.minScore` |
| `value` | TEXT (JSON) | Значение |
| `updated_at` | TEXT | |

Секреты (токены) в `settings` не хранятся — только в `.env`.

---

## 3. Индексы

Обязательные (создаются в миграции):

```sql
CREATE UNIQUE INDEX ux_vacancies_source_external ON vacancies (source, external_id);
CREATE INDEX ix_vacancies_published_at ON vacancies (published_at DESC);
CREATE INDEX ix_vacancies_area ON vacancies (area_external_id);
CREATE INDEX ix_matches_score ON matches (score DESC);
CREATE INDEX ix_matches_status ON matches (status);
CREATE INDEX ix_jobs_status ON jobs (status);
CREATE INDEX ix_jobs_created_at ON jobs (created_at DESC);
CREATE INDEX ix_jobs_resume ON jobs (resume_id);
CREATE INDEX ix_spv_vacancy ON search_profile_vacancies (vacancy_id);
CREATE UNIQUE INDEX ux_resume_languages_resume_language ON resume_languages (resume_id, language);
CREATE INDEX ix_resume_languages_resume ON resume_languages (resume_id);
CREATE INDEX ix_resume_educations_resume ON resume_educations (resume_id);
CREATE INDEX ix_resume_courses_resume ON resume_courses (resume_id);
```

Правило: индекс добавляется вместе с запросом, который его требует, и с объяснением
в комментарии миграции.

---

## 4. Правила миграций

1. Миграции пишутся вручную как SQL-файлы в `server/src/db/migrations/`,
   применяются `npm run db:migrate` в порядке имён.
2. **Применённую миграцию нельзя редактировать.** Ошибка исправляется новой миграцией.
3. Каждая миграция атомарна и имеет осмысленное имя (`0003_add_matches_reasons`).
4. Деструктивные изменения (удаление колонки/таблицы, смена типа) требуют:
   шаг 1 — добавить новое, шаг 2 — перенести данные, шаг 3 — удалить старое
   отдельной миграцией; и упоминания в отчёте.
5. Перед применением рискованной миграции — копия файла БД в `data/backups/`.
6. Миграции не содержат данных, зависящих от окружения (никаких абсолютных путей, id).
7. Сиды (`server/src/db/seed/`) отделены от миграций и запускаются вручную.

---

## 5. Правила запросов

- Запрещён `SELECT *` в коде приложения (кроме отладочных скриптов): перечисляйте колонки.
- Пагинация — keyset (`WHERE published_at < :cursor ORDER BY published_at DESC LIMIT :n`)
  для больших выборок; `OFFSET` допустим только до 10 000 строк.
- Транзакции — через `BEGIN`/`COMMIT` в `node:sqlite`; пакетные вставки — пачками
  не более 500 строк.
- Даты сравниваются строками ISO-8601 — это корректно при едином формате.
- Все запросы живут в `server/src/db/repositories/`; SQL в роутах и сервисах запрещён.
