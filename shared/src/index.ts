// Общий контракт панели и сервера: zod-схемы, DTO, перечисления статусов.

/** Элемент списка резюме — ответ `GET /resume`. */
export interface ResumeListItem {
  id: number;
  name: string;
  archive: boolean;
}
