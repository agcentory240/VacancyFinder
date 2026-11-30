// Общий контракт панели и сервера: zod-схемы, DTO, перечисления статусов.

/** Элемент списка и детальная карточка резюме — ответ `GET /resume`, `GET /resume/:id`. */
export interface ResumeListItem {
  id: number;
  /** Внутреннее название резюме. */
  name: string;
  /** Фамилия кандидата (обязательна при создании). */
  lastName: string;
  /** Имя кандидата (обязательно при создании). */
  firstName: string;
  middleName: string | null;
  /** Должность кандидата (обязательна при создании). */
  position: string;
  /** Специализации одной строкой через запятую (обязательны при создании). */
  specializations: string;
  /** Текст блока «Обо мне» (обязателен при создании). */
  about: string;
  city: string | null;
  age: number | null;
  contactWhatsapp: string | null;
  contactTelegram: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactMax: string | null;
  archive: boolean;
  /** Готовый поисковый URL hh.ru; null — не настроен. */
  hhSearchQuery: string | null;
  /** Поисковые фразы резюме в порядке добавления; пустой массив — поиск не настроен. */
  searchPhrases: string[];
}

/** Параметры запроса `GET /resume`. */
export interface ResumeListQuery {
  /** true — вернуть и активные, и архивные резюме; false/не задано — только активные. */
  withArchive?: boolean;
}

/** Тело запроса `POST /resume` — создание резюме. */
export interface ResumeCreateInput {
  name: string;
  lastName: string;
  firstName: string;
  /** Должность кандидата (обязательна). */
  position: string;
  /** Специализации одной строкой через запятую (обязательны). */
  specializations: string;
  /** Текст блока «Обо мне» (обязателен). */
  about: string;
  middleName?: string | null;
  city?: string | null;
  age?: number | null;
  contactWhatsapp?: string | null;
  contactTelegram?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactMax?: string | null;
  /** Готовый поисковый URL hh.ru. */
  hhSearchQuery?: string | null;
}

/**
 * Тело запроса `PATCH /resume/:id` — частичное обновление резюме.
 * Передаются только изменяемые поля; отсутствующие поля не трогаются.
 */
export interface ResumeUpdateInput {
  name?: string;
  lastName?: string;
  firstName?: string;
  /** Должность; очистить нельзя (пустое значение → 400). */
  position?: string;
  /** Специализации через запятую; очистить нельзя (пустое значение → 400). */
  specializations?: string;
  /** Блок «Обо мне»; очистить нельзя (пустое значение → 400). */
  about?: string;
  middleName?: string | null;
  city?: string | null;
  age?: number | null;
  contactWhatsapp?: string | null;
  contactTelegram?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactMax?: string | null;
  /** Готовый поисковый URL hh.ru; null или пустая строка — очистить. */
  hhSearchQuery?: string | null;
  archive?: boolean;
}

/** Тело запроса `PATCH /resume/:id` — отправка резюме в архив или возврат из архива. */
export interface ResumeArchiveInput {
  /** true — в архив, false — вернуть из архива. */
  archive: boolean;
}

/** Уровень владения языком (шкала CEFR + «родной») с пояснением для интерфейса. */
export const RESUME_LANGUAGE_LEVELS = [
  {
    code: 'A1',
    label: 'A1 — Начальный',
    description: 'Понимаю и использую знакомые повседневные выражения и простые фразы.',
  },
  {
    code: 'A2',
    label: 'A2 — Элементарный',
    description: 'Общаюсь в простых бытовых ситуациях, объясняюсь короткими фразами.',
  },
  {
    code: 'B1',
    label: 'B1 — Средний',
    description: 'Поддерживаю разговор на знакомые темы, описываю опыт и планы.',
  },
  {
    code: 'B2',
    label: 'B2 — Выше среднего',
    description: 'Свободно общаюсь на рабочие темы, понимаю сложные тексты.',
  },
  {
    code: 'C1',
    label: 'C1 — Продвинутый',
    description: 'Говорю бегло и спонтанно, использую язык в работе и обучении.',
  },
  {
    code: 'C2',
    label: 'C2 — Свободное владение',
    description: 'Понимаю практически всё, выражаю мысли точно и свободно.',
  },
  {
    code: 'NATIVE',
    label: 'Родной язык',
    description: 'Язык, на котором говорю с рождения или владею на уровне носителя.',
  },
] as const;

/** Код уровня владения языком. */
export type ResumeLanguageLevel = (typeof RESUME_LANGUAGE_LEVELS)[number]['code'];

/** Язык резюме — элемент ответа `GET /resume/:id/languages`. */
export interface ResumeLanguage {
  id: number;
  resumeId: number;
  /** Название языка («Английский»). */
  language: string;
  level: ResumeLanguageLevel;
}

/** Тело запроса `POST /resume/:id/languages` — добавление языка. */
export interface ResumeLanguageInput {
  language: string;
  level: ResumeLanguageLevel;
}

/** Тело запроса `PUT /resume/:id/languages` — замена списка языков целиком. */
export interface ResumeLanguagesReplaceInput {
  languages: ResumeLanguageInput[];
}

/** Проверяет, что значение — допустимый уровень CEFR. */
export function isResumeLanguageLevel(value: unknown): value is ResumeLanguageLevel {
  return RESUME_LANGUAGE_LEVELS.some((level) => level.code === value);
}

/** Уровень образования с подписью для интерфейса. */
export const RESUME_EDUCATION_LEVELS = [
  { code: 'SECONDARY', label: 'Среднее' },
  { code: 'SECONDARY_SPECIAL', label: 'Среднее специальное' },
  { code: 'INCOMPLETE_HIGHER', label: 'Неоконченное высшее' },
  { code: 'HIGHER', label: 'Высшее' },
  { code: 'BACHELOR', label: 'Бакалавр' },
  { code: 'MASTER', label: 'Магистр' },
] as const;

/** Код уровня образования. */
export type ResumeEducationLevel = (typeof RESUME_EDUCATION_LEVELS)[number]['code'];

/** Запись об образовании — элемент ответа `GET /resume/:id/educations`. */
export interface ResumeEducation {
  id: number;
  resumeId: number;
  /** Название учебного заведения (обязательно). */
  name: string;
  /** Специальность (обязательна). */
  specialty: string;
  level: ResumeEducationLevel;
  /** Год окончания; null — не указан. */
  graduationYear: number | null;
}

/** Тело запроса `POST /resume/:id/educations` — добавление образования. */
export interface ResumeEducationInput {
  name: string;
  specialty: string;
  level: ResumeEducationLevel;
  graduationYear?: number | null;
}

/** Тело запроса `PUT /resume/:id/educations` — замена списка образования целиком. */
export interface ResumeEducationsReplaceInput {
  educations: ResumeEducationInput[];
}

/** Проверяет, что значение — допустимый уровень образования. */
export function isResumeEducationLevel(value: unknown): value is ResumeEducationLevel {
  return RESUME_EDUCATION_LEVELS.some((level) => level.code === value);
}

/** Курс или повышение квалификации — элемент ответа `GET /resume/:id/courses`. */
export interface ResumeCourse {
  id: number;
  resumeId: number;
  /** Название курса/программы (обязательно). */
  name: string;
  /** Проводившая организация; null — не указана. */
  organization: string | null;
  /** Специализация; null — не указана. */
  specialty: string | null;
  /** Год окончания; null — не указан. */
  graduationYear: number | null;
}

/** Тело запроса `POST /resume/:id/courses` — добавление курса. */
export interface ResumeCourseInput {
  name: string;
  organization?: string | null;
  specialty?: string | null;
  graduationYear?: number | null;
}

/** Тело запроса `PUT /resume/:id/courses` — замена списка курсов целиком. */
export interface ResumeCoursesReplaceInput {
  courses: ResumeCourseInput[];
}

/** Проект резюме — элемент ответа `GET /resume/:id/projects`. */
export interface ResumeProject {
  id: number;
  resumeId: number;
  /** Название проекта (обязательно). */
  name: string;
  /** Ссылка на проект или репозиторий; null — не указана. */
  url: string | null;
  /** Описание проекта (обязательно). */
  description: string;
  /** Использованный стек; null — не указан. */
  stack: string | null;
  /** Роль в проекте; null — не указана. */
  role: string | null;
  /**
   * Расширенное описание для генерации сопроводительных писем (README, инструкции).
   * null — не заполнено; в интерфейсе резюме не выводится.
   */
  aiDescription: string | null;
}

/** Тело запроса `POST /resume/:id/projects` — добавление проекта. */
export interface ResumeProjectInput {
  name: string;
  description: string;
  url?: string | null;
  stack?: string | null;
  role?: string | null;
  aiDescription?: string | null;
}

/** Тело запроса `PUT /resume/:id/projects` — замена списка проектов целиком. */
export interface ResumeProjectsReplaceInput {
  projects: ResumeProjectInput[];
}

/** Опыт работы резюме — элемент ответа `GET /resume/:id/experiences`. */
export interface ResumeExperience {
  id: number;
  resumeId: number;
  /** Порядковый номер позиции (≥ 1). Список всегда сортируется по нему. */
  position: number;
  /** Компания (обязательно). */
  company: string;
  /** Должность или профессия (обязательно). */
  title: string;
  /** Месяц начала работы (1..12). */
  startMonth: number;
  /** Год начала работы. */
  startYear: number;
  /** Месяц окончания (1..12); null — не указан. */
  endMonth: number | null;
  /** Год окончания; null — не указан. */
  endYear: number | null;
  /** Обязанности (обязательно). */
  responsibilities: string;
  /** Достижения; null — не указаны. */
  achievements: string | null;
  /**
   * Дополнительная информация для ИИ: учитывается при генерации сопроводительных писем.
   * null — не заполнено; в интерфейсе резюме не выводится.
   */
  aiDescription: string | null;
  /** Стек; null — не указан. */
  stack: string | null;
}

/** Тело запроса `POST /resume/:id/experiences` — добавление опыта работы. */
export interface ResumeExperienceInput {
  position: number;
  company: string;
  title: string;
  startMonth: number;
  startYear: number;
  responsibilities: string;
  endMonth?: number | null;
  endYear?: number | null;
  achievements?: string | null;
  aiDescription?: string | null;
  stack?: string | null;
}

/** Тело запроса `PUT /resume/:id/experiences` — замена списка опыта целиком. */
export interface ResumeExperiencesReplaceInput {
  experiences: ResumeExperienceInput[];
}

/** Навык резюме — элемент ответа `GET /resume/:id/skills`. */
export interface ResumeSkill {
  id: number;
  resumeId: number;
  /** Название навыка (обязательно, уникально в рамках резюме). */
  name: string;
}

/** Тело запроса `POST /resume/:id/skills` — добавление навыка. */
export interface ResumeSkillInput {
  name: string;
}

/** Тело запроса `PUT /resume/:id/skills` — замена списка навыков целиком. */
export interface ResumeSkillsReplaceInput {
  skills: ResumeSkillInput[];
}

/** Ответ `POST /resume/:id/skills/ai-suggest` — предложенные ИИ навыки (ещё не сохранены). */
export interface ResumeSkillSuggestionsResult {
  ok: true;
  resumeId: number;
  skills: ResumeSkillInput[];
}

/** Поисковая фраза резюме — элемент ответа `GET /resume/:id/search-phrases`. */
export interface ResumeSearchPhrase {
  id: number;
  resumeId: number;
  /** Поисковая фраза для hh.ru (уникальна в рамках резюме). */
  phrase: string;
}

/** Тело запроса `POST /resume/:id/search-phrases` — добавление фразы. */
export interface ResumeSearchPhraseInput {
  phrase: string;
}

/** Тело запроса `PUT /resume/:id/search-phrases` — замена списка фраз целиком. */
export interface ResumeSearchPhrasesReplaceInput {
  phrases: ResumeSearchPhraseInput[];
}

/** Стоп-слово резюме — элемент ответа `GET /resume/:id/stop-words`. */
export interface ResumeStopWord {
  id: number;
  resumeId: number;
  /** Стоп-слово: вакансии с ним в названии признаются негодными. */
  word: string;
}

/** Тело запроса `POST /resume/:id/stop-words` — добавление стоп-слова. */
export interface ResumeStopWordInput {
  word: string;
}

/** Тело запроса `PUT /resume/:id/stop-words` — замена списка стоп-слов целиком. */
export interface ResumeStopWordsReplaceInput {
  words: ResumeStopWordInput[];
}

/** Ответ `GET /resume/:id/markdown` — markdown резюме и путь к сформированному файлу. */
export interface ResumeMarkdownResult {
  ok: true;
  /** Путь к файлу относительно корня проекта: `resume/<id>/my_resume.MD`. */
  path: string;
  /** Сформированный markdown-текст резюме. */
  markdown: string;
}

/** Статус браузерного профиля резюме: создан или требует создания. */
export type BrowserProfileStatusValue = 'created' | 'missing';

/** Ответ `GET /resume/:id/browser-profile` — статус профиля браузера. */
export interface BrowserProfileStatus {
  ok: true;
  /** true, если профиль создан и содержит данные авторизации. */
  created: boolean;
  status: BrowserProfileStatusValue;
}

/** Ответ `POST /resume/:id/browser-profile` — профиль создан, браузер открыт. */
export interface BrowserProfileCreateResult {
  ok: true;
  created: true;
  status: 'created';
  /** Абсолютный путь к каталогу профиля на сервере. */
  profileDir: string;
}

/** Ответ `POST /resume/:id/browser-profile/close` — браузер профиля закрыт. */
export interface BrowserProfileCloseResult {
  ok: true;
  /** true, если открытый браузер был и его закрыли. */
  closed: boolean;
}

/** Период поиска вакансий: 7/3/1 — число дней, 0 — за всё время. */
export type VacancySearchPeriod = 7 | 3 | 1 | 0;

/**
 * Решение пользователя по вакансии:
 * `applied` — «Откликнулись», `wrong_profile` — «Не тот профиль»,
 * `ignored` — «Не учитываем», `rejected` — «Отклонено».
 * Не размеченная вакансия хранится со значением `null`.
 */
export type VacancyStatus = 'applied' | 'wrong_profile' | 'ignored' | 'rejected';

/** Справочник статусов вакансии с подписями для интерфейса. */
export const VACANCY_STATUSES = [
  { code: 'applied', label: 'Откликнулись' },
  { code: 'wrong_profile', label: 'Не тот профиль' },
  { code: 'ignored', label: 'Не учитываем' },
  { code: 'rejected', label: 'Отклонено' },
] as const;

/** Проверяет, что значение — допустимый статус вакансии. */
export function isVacancyStatus(value: unknown): value is VacancyStatus {
  return VACANCY_STATUSES.some((status) => status.code === value);
}

/** Тело запроса `POST /vacancies/search` — запуск поиска вакансий по резюме. */
export interface VacancySearchStartInput {
  /** ID резюме, по которому выполняется поиск. */
  resume_id: number;
  /** Период поиска вакансий. */
  search_period: VacancySearchPeriod;
}

/** Тип длительной задачи очереди. */
export type JobType = 'vacancy_search' | 'vacancy_ai_filter' | 'vacancy_ai_analysis';

/** Статус длительной задачи. */
export type JobStatus = 'queued' | 'running' | 'succeeded' | 'partial' | 'failed' | 'cancelled';

/** Счётчики выполнения задачи; наполняются обработчиком по мере работы. */
export interface JobStats {
  requests?: number;
  pages?: number;
  inserted?: number;
  updated?: number;
  skipped?: number;
  errors?: number;
  /** Сколько вакансий получили полный текст при детальном парсинге. */
  aiParsed?: number;
  /** Сколько вакансий прошли детальный ИИ-анализ. */
  aiAnalyzed?: number;
}

/** Задача очереди — элемент ответа `GET /jobs`, `GET /jobs/:id`. */
export interface Job {
  id: number;
  type: JobType;
  status: JobStatus;
  /** ID резюме, по которому выполняется поиск; null — задача не привязана к резюме. */
  resumeId: number | null;
  /** Период поиска в днях (0 — за всё время); null — не задан. */
  searchPeriod: VacancySearchPeriod | null;
  /** Прогресс в процентах, 0..100. */
  progress: number;
  /** Текущая поисковая фраза; null — ещё не задана. */
  currentPhrase: string | null;
  /** Всего страниц выдачи по текущей фразе; null — ещё не определено. */
  totalPages: number | null;
  /** Сколько страниц текущей фразы уже обработано. */
  processedPages: number;
  /** Счётчики выполнения; null — ещё не заполнены. */
  stats: JobStats | null;
  /** Причина ошибки или отмены; null — нет. */
  errorMessage: string | null;
  /** ISO-8601 UTC. */
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

/** Ответ `POST /vacancies/search` — задача поставлена в очередь. */
export interface VacancySearchStartResult {
  ok: true;
  jobId: number;
  status: JobStatus;
}

/** Ответ `POST /vacancies/ai-filter` — задача ИИ-фильтрации поставлена в очередь. */
export interface VacancyAiFilterStartResult {
  ok: true;
  jobId: number;
  status: JobStatus;
}

/** Ответ `POST /vacancies/ai-analysis` — задача детального анализа поставлена в очередь. */
export interface VacancyAiAnalysisStartResult {
  ok: true;
  jobId: number;
  status: JobStatus;
}

/** Ответ `POST /jobs/:job_id/cancel` — задача отменена; `job` — новое состояние. */
export interface JobCancelResult {
  ok: true;
  job: Job;
}

/** Ответ `DELETE /vacancies/:vacancy_id` — вакансия удалена. */
export interface VacancyDeleteResult {
  ok: true;
  /** Сколько JSON-файлов вакансии удалено из профилей резюме. */
  removedFiles: number;
  /** Сколько записей `vacancies` удалено. */
  removedVacancies: number;
}

/** Ответ `DELETE /vacancies/resume/:resume_id` — вакансии резюме очищены. */
export interface VacancyCleanupResult {
  ok: true;
  /** Сколько JSON-файлов вакансий удалено. */
  removedFiles: number;
  /** Сколько записей `vacancies` удалено. */
  removedVacancies: number;
  /** Сколько задач очереди резюме удалено. */
  removedJobs: number;
}

/**
 * Минимальный процент соответствия, при котором вакансия считается подходящей:
 * «жёлтый» и «зелёный» скор в интерфейсе.
 */
export const VACANCY_SUITABLE_MIN_SCORE = 40;

/**
 * Параметры запроса `GET /vacancies` — список найденных вакансий.
 * По умолчанию возвращаются вакансии всех статусов; `include_rejected=false`
 * исключает вакансии со статусом `rejected`, `unmarked_only=true` — оставляет
 * только вакансии без статуса, `status` — только вакансии с указанным статусом.
 * `resume_id` ограничивает выборку вакансиями указанного резюме.
 */
export interface VacancyListQuery {
  /** Размер страницы, по умолчанию 50, максимум 200. */
  limit?: number;
  /** Курсор следующей страницы из предыдущего ответа. */
  cursor?: string;
  /** ID резюме: только его найденные вакансии; не задан — все вакансии. */
  resume_id?: number;
  /** Минимальный процент соответствия (0..100); не задан — без фильтра по скору. */
  min_score?: number;
  /** Показывать отклонённые вакансии; по умолчанию `true`. */
  include_rejected?: boolean;
  /** Только вакансии без статуса (не размеченные); по умолчанию `false`. */
  unmarked_only?: boolean;
  /** Только вакансии с этим статусом; не задан — без фильтра по статусу. */
  status?: VacancyStatus;
}

/** Элемент списка найденных вакансий — ответ `GET /vacancies`. */
export interface VacancyListItem {
  /** id вакансии на hh.ru. */
  id: string;
  name: string;
  company: string | null;
  /** Краткое описание из выдачи hh.ru; null — не удалось собрать. */
  description: string | null;
  /** Ссылка на карточку вакансии; null — не извлечена. */
  url: string | null;
  /** Решение по вакансии; null — не размечено. */
  status: VacancyStatus | null;
  /** Текст отклика; пустая строка — отклик не составлен. */
  responseText: string;
  /** Краткий ответ ИИ-фильтра; null — вакансия ещё не проверялась. */
  aiReason: string | null;
  /** Процент соответствия из детального анализа, 0..100; null — анализ не выполнялся. */
  aiScore: number | null;
  /** Текст детального анализа с рекомендациями; null — анализ не выполнялся. */
  aiAnalysis: string | null;
  /** Время последней фиксации парсером, ISO-8601 UTC. */
  parsedAt: string;
}

/** Ответ `GET /vacancies` — страница списка, свежие сверху. */
export interface VacancyListResult {
  ok: true;
  items: VacancyListItem[];
  /** Всего вакансий с учётом фильтра по резюме (без учёта пагинации). */
  total: number;
  /** Курсор следующей страницы; null — данных больше нет. */
  nextCursor: string | null;
}

/** Тело запроса `PATCH /vacancies/:id` — решение пользователя по вакансии. */
export interface VacancyReviewInput {
  /** Новый статус вакансии. */
  status: VacancyStatus;
  /** true — отметить вакансию просмотренной; по умолчанию true. */
  viewed?: boolean;
  /** Новый текст отклика; не передаётся — текст не меняется. */
  response_text?: string;
}

/** Тело запроса `POST /vacancies/:id/response` — генерация отклика по резюме. */
export interface VacancyResponseGenerateInput {
  /** ID резюме, под которое составляется отклик. */
  resume_id: number;
}

/** Ответ `POST /vacancies/:id/response` — сгенерированный текст отклика. */
export interface VacancyResponseResult {
  ok: true;
  /** Готовый текст отклика; пользователь может отредактировать его в панели. */
  response: string;
}

/** Ответ `GET /dashboard/stats` — сводные показатели главной страницы. */
export interface DashboardStats {
  ok: true;
  /** Всего загруженных вакансий hh. */
  totalVacancies: number;
  /** Всего активных (не архивных) резюме. */
  totalResumes: number;
  /** Вакансии со скором детального анализа не ниже порога подходящих. */
  totalSelected: number;
  /** Вакансии, по которым пользователь откликнулся. */
  totalApplied: number;
  /** Отобранные вакансии без решения пользователя. */
  newSelected: number;
  /** Последняя созданная задача очереди; null — задач ещё не было. */
  lastJob: Job | null;
  /** Время формирования ответа, ISO-8601 UTC. */
  generatedAt: string;
}
