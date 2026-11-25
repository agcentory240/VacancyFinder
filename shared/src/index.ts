// Общий контракт панели и сервера: zod-схемы, DTO, перечисления статусов.

/** Элемент списка резюме — ответ `GET /resume`. */
export interface ResumeListItem {
  id: number;
  name: string;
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
}
