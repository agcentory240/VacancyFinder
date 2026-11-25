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
  city: string | null;
  age: number | null;
  contactWhatsapp: string | null;
  contactTelegram: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactMax: string | null;
  archive: boolean;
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
  middleName?: string | null;
  city?: string | null;
  age?: number | null;
  contactWhatsapp?: string | null;
  contactTelegram?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactMax?: string | null;
}

/**
 * Тело запроса `PATCH /resume/:id` — частичное обновление резюме.
 * Передаются только изменяемые поля; отсутствующие поля не трогаются.
 */
export interface ResumeUpdateInput {
  name?: string;
  lastName?: string;
  firstName?: string;
  middleName?: string | null;
  city?: string | null;
  age?: number | null;
  contactWhatsapp?: string | null;
  contactTelegram?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactMax?: string | null;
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
