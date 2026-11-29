// Чтение и запись резюме. SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';
import { listPhrasesByResumeIds } from './resume-search-phrase.repository.js';

/** Полная карточка резюме (используется и в списке, и в детальном ответе). */
export interface ResumeListItem {
  id: number;
  name: string;
  lastName: string;
  firstName: string;
  middleName: string | null;
  position: string;
  specializations: string;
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

interface ResumeRow {
  id: number;
  name: string;
  last_name: string;
  first_name: string;
  middle_name: string | null;
  position: string;
  specializations: string;
  about: string;
  city: string | null;
  age: number | null;
  contact_whatsapp: string | null;
  contact_telegram: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_max: string | null;
  archive: number;
  hh_search_query: string | null;
}

/** Список колонок для чтения — единый источник для всех SELECT. */
const RESUME_COLUMNS = [
  'id',
  'name',
  'last_name',
  'first_name',
  'middle_name',
  'position',
  'specializations',
  'about',
  'city',
  'age',
  'contact_whatsapp',
  'contact_telegram',
  'contact_email',
  'contact_phone',
  'contact_max',
  'archive',
  'hh_search_query',
].join(', ');

function toListItem(row: ResumeRow, searchPhrases: string[]): ResumeListItem {
  return {
    id: Number(row.id),
    name: row.name,
    lastName: row.last_name,
    firstName: row.first_name,
    middleName: row.middle_name,
    position: row.position,
    specializations: row.specializations,
    about: row.about,
    city: row.city,
    age: row.age === null ? null : Number(row.age),
    contactWhatsapp: row.contact_whatsapp,
    contactTelegram: row.contact_telegram,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    contactMax: row.contact_max,
    archive: Number(row.archive) === 1,
    hhSearchQuery: row.hh_search_query,
    searchPhrases,
  };
}

export interface ListResumesOptions {
  /** true — вернуть активные и архивные; false/не задано — только активные. */
  withArchive?: boolean;
}

export function listResumes(options: ListResumesOptions = {}): ResumeListItem[] {
  const sql = options.withArchive
    ? `SELECT ${RESUME_COLUMNS} FROM resume ORDER BY id DESC`
    : `SELECT ${RESUME_COLUMNS} FROM resume WHERE archive = 0 ORDER BY id DESC`;

  const rows = getDb().prepare(sql).all() as unknown as ResumeRow[];
  const phrasesByResume = listPhrasesByResumeIds(rows.map((row) => Number(row.id)));

  return rows.map((row) => toListItem(row, phrasesByResume.get(Number(row.id)) ?? []));
}

/** Возвращает резюме по ID или null, если записи нет. */
export function getResumeById(id: number): ResumeListItem | null {
  const row = getDb()
    .prepare(`SELECT ${RESUME_COLUMNS} FROM resume WHERE id = ?`)
    .get(id) as unknown as ResumeRow | undefined;

  if (!row) {
    return null;
  }

  return toListItem(row, listPhrasesByResumeIds([id]).get(id) ?? []);
}

export interface CreateResumeInput {
  name: string;
  lastName: string;
  firstName: string;
  /** Обязательно в API; в репозитории допускается пустое значение для совместимости. */
  position?: string;
  specializations?: string;
  about?: string;
  middleName?: string | null;
  city?: string | null;
  age?: number | null;
  contactWhatsapp?: string | null;
  contactTelegram?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactMax?: string | null;
  hhSearchQuery?: string | null;
}

/** Создаёт резюме и возвращает сохранённую запись. */
export function createResume(input: CreateResumeInput): ResumeListItem {
  const result = getDb()
    .prepare(
      `INSERT INTO resume (
         name, last_name, first_name, middle_name, position, specializations, about,
         city, age, contact_whatsapp, contact_telegram, contact_email, contact_phone, contact_max,
         hh_search_query
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.name,
      input.lastName,
      input.firstName,
      input.middleName ?? null,
      input.position ?? '',
      input.specializations ?? '',
      input.about ?? '',
      input.city ?? null,
      input.age ?? null,
      input.contactWhatsapp ?? null,
      input.contactTelegram ?? null,
      input.contactEmail ?? null,
      input.contactPhone ?? null,
      input.contactMax ?? null,
      input.hhSearchQuery ?? null,
    );

  const id = Number(result.lastInsertRowid);
  const created = getResumeById(id);

  if (!created) {
    throw new Error('Не удалось прочитать созданное резюме');
  }

  return created;
}

/** Разрешённые к частичному обновлению поля и их колонки в БД. */
export interface ResumePatch {
  name?: string;
  lastName?: string;
  firstName?: string;
  position?: string;
  specializations?: string;
  about?: string;
  middleName?: string | null;
  city?: string | null;
  age?: number | null;
  contactWhatsapp?: string | null;
  contactTelegram?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactMax?: string | null;
  hhSearchQuery?: string | null;
  archive?: boolean;
}

const PATCH_COLUMNS: Record<keyof ResumePatch, string> = {
  name: 'name',
  lastName: 'last_name',
  firstName: 'first_name',
  position: 'position',
  specializations: 'specializations',
  about: 'about',
  middleName: 'middle_name',
  city: 'city',
  age: 'age',
  contactWhatsapp: 'contact_whatsapp',
  contactTelegram: 'contact_telegram',
  contactEmail: 'contact_email',
  contactPhone: 'contact_phone',
  contactMax: 'contact_max',
  hhSearchQuery: 'hh_search_query',
  archive: 'archive',
};

/**
 * Частично обновляет резюме: меняются только переданные поля.
 * Возвращает null, если записи нет.
 */
export function updateResume(id: number, patch: ResumePatch): ResumeListItem | null {
  const entries = (Object.keys(PATCH_COLUMNS) as Array<keyof ResumePatch>)
    .filter((key) => patch[key] !== undefined)
    .map((key) => {
      const value = patch[key];
      return { column: PATCH_COLUMNS[key], value: key === 'archive' ? (value ? 1 : 0) : value };
    });

  if (entries.length === 0) {
    return getResumeById(id);
  }

  const assignments = entries.map((entry) => `${entry.column} = ?`).join(', ');
  const values = entries.map((entry) => entry.value as string | number | null);

  const result = getDb()
    .prepare(`UPDATE resume SET ${assignments} WHERE id = ?`)
    .run(...values, id);

  if (result.changes === 0) {
    return null;
  }

  return getResumeById(id);
}

/** Обновляет название резюме. Возвращает null, если записи нет. */
export function updateResumeName(id: number, name: string): ResumeListItem | null {
  return updateResume(id, { name });
}

/** Суффикс названия копии: «(Копия от 25.11.2026 23:45)». */
function copySuffix(now: Date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  const date = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

  return `(Копия от ${date} ${time})`;
}

/** Дочерние таблицы резюме и колонки, которые копируются вместе с `resume_id`. */
const CHILD_TABLES = [
  { table: 'resume_languages', columns: ['language', 'level'] },
  { table: 'resume_educations', columns: ['name', 'specialty', 'level', 'graduation_year'] },
  { table: 'resume_courses', columns: ['name', 'organization', 'specialty', 'graduation_year'] },
  { table: 'resume_skills', columns: ['name'] },
  { table: 'resume_search_phrases', columns: ['phrase'] },
  { table: 'resume_stop_words', columns: ['word'] },
  {
    table: 'resume_projects',
    columns: ['name', 'url', 'description', 'stack', 'role', 'ai_description'],
  },
  {
    table: 'resume_experiences',
    columns: [
      'position',
      'company',
      'title',
      'start_month',
      'start_year',
      'end_month',
      'end_year',
      'responsibilities',
      'achievements',
      'ai_description',
      'stack',
    ],
  },
] as const;

/**
 * Полностью клонирует резюме и все связанные записи в одной транзакции.
 * Копия всегда активна (`archive = 0`), к названию добавляется «(Копия от дата время)».
 * Возвращает созданную карточку или null, если исходного резюме нет.
 */
export function duplicateResume(id: number): ResumeListItem | null {
  const db = getDb();

  const source = db
    .prepare(`SELECT ${RESUME_COLUMNS} FROM resume WHERE id = ?`)
    .get(id) as unknown as ResumeRow | undefined;

  if (!source) {
    return null;
  }

  let newId: number;

  db.exec('BEGIN');
  try {
    const result = db
      .prepare(
        `INSERT INTO resume (
           name, last_name, first_name, middle_name, position, specializations, about,
           city, age, contact_whatsapp, contact_telegram, contact_email, contact_phone,
           contact_max, hh_search_query, archive
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      )
      .run(
        `${source.name} ${copySuffix()}`,
        source.last_name,
        source.first_name,
        source.middle_name,
        source.position,
        source.specializations,
        source.about,
        source.city,
        source.age,
        source.contact_whatsapp,
        source.contact_telegram,
        source.contact_email,
        source.contact_phone,
        source.contact_max,
        source.hh_search_query,
      );

    newId = Number(result.lastInsertRowid);

    for (const { table, columns } of CHILD_TABLES) {
      const list = columns.join(', ');

      db.prepare(
        `INSERT INTO ${table} (resume_id, ${list})
         SELECT ?, ${list} FROM ${table} WHERE resume_id = ?`,
      ).run(newId, id);
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return getResumeById(newId);
}

/** Переводит резюме в архив или возвращает из него. Возвращает null, если записи нет. */
export function setResumeArchive(id: number, archive: boolean): ResumeListItem | null {
  return updateResume(id, { archive });
}
