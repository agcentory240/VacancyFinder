// Очередь длительных задач (jobs). SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';

/** Допустимые типы задач. */
export type JobType = 'vacancy_search';

/** Допустимые статусы задачи. */
export type JobStatus = 'queued' | 'running' | 'succeeded' | 'partial' | 'failed' | 'cancelled';

/** Счётчики выполнения задачи. */
export interface JobStats {
  requests?: number;
  pages?: number;
  inserted?: number;
  updated?: number;
  skipped?: number;
  errors?: number;
}

/** Задача очереди в доменном виде. */
export interface Job {
  id: number;
  type: JobType;
  status: JobStatus;
  resumeId: number | null;
  searchPeriod: number | null;
  progress: number;
  stats: JobStats | null;
  errorMessage: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

interface JobRow {
  id: number;
  type: string;
  status: string;
  resume_id: number | null;
  search_period: number | null;
  progress: number;
  stats: string | null;
  error_message: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

/** Список колонок для чтения — единый источник для всех SELECT. */
const JOB_COLUMNS = [
  'id',
  'type',
  'status',
  'resume_id',
  'search_period',
  'progress',
  'stats',
  'error_message',
  'created_at',
  'started_at',
  'finished_at',
].join(', ');

/** Разбирает JSON-статистику; при мусоре возвращает null, не ломая чтение. */
function parseStats(raw: string | null): JobStats | null {
  if (!raw) {
    return null;
  }

  try {
    const value = JSON.parse(raw) as unknown;

    return value && typeof value === 'object' ? (value as JobStats) : null;
  } catch {
    return null;
  }
}

function toJob(row: JobRow): Job {
  return {
    id: Number(row.id),
    type: row.type as JobType,
    status: row.status as JobStatus,
    resumeId: row.resume_id === null ? null : Number(row.resume_id),
    searchPeriod: row.search_period === null ? null : Number(row.search_period),
    progress: Number(row.progress),
    stats: parseStats(row.stats),
    errorMessage: row.error_message,
    createdAt: row.created_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  };
}

/** Все задачи, новые сверху. */
export function listJobs(): Job[] {
  const rows = getDb()
    .prepare(`SELECT ${JOB_COLUMNS} FROM jobs ORDER BY id DESC`)
    .all() as unknown as JobRow[];

  return rows.map(toJob);
}

/** Задача по ID или null, если записи нет. */
export function getJobById(id: number): Job | null {
  const row = getDb()
    .prepare(`SELECT ${JOB_COLUMNS} FROM jobs WHERE id = ?`)
    .get(id) as unknown as JobRow | undefined;

  return row ? toJob(row) : null;
}

/** true, если есть задача в статусе `queued` или `running`. */
export function hasActiveJob(): boolean {
  const row = getDb()
    .prepare("SELECT id FROM jobs WHERE status IN ('queued', 'running') LIMIT 1")
    .get();

  return row !== undefined;
}

export interface CreateJobInput {
  type: JobType;
  resumeId?: number | null;
  searchPeriod?: number | null;
}

/** Создаёт задачу со статусом `queued` и возвращает её. */
export function createJob(input: CreateJobInput): Job {
  const result = getDb()
    .prepare(
      `INSERT INTO jobs (type, status, resume_id, search_period)
       VALUES (?, 'queued', ?, ?)`,
    )
    .run(input.type, input.resumeId ?? null, input.searchPeriod ?? null);

  const created = getJobById(Number(result.lastInsertRowid));

  if (!created) {
    throw new Error('Не удалось прочитать созданную задачу');
  }

  return created;
}

/** Результат удаления задачи. */
export type DeleteJobResult = 'deleted' | 'not_found' | 'running';

/** Удаляет задачу. Выполняющуюся задачу (`running`) удалять нельзя. */
export function deleteJob(id: number): DeleteJobResult {
  const job = getJobById(id);

  if (!job) {
    return 'not_found';
  }

  if (job.status === 'running') {
    return 'running';
  }

  getDb().prepare('DELETE FROM jobs WHERE id = ?').run(id);

  return 'deleted';
}
