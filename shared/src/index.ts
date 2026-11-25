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
