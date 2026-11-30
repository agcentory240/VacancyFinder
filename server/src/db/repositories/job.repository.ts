// Очередь длительных задач (jobs). SQL только здесь, в роутах — вызов функций репозитория.
import { getDb } from '../client.js';

/** Допустимые типы задач. */
export type JobType = 'vacancy_search' | 'vacancy_ai_filter' | 'vacancy_ai_analysis';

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
  /** Сколько вакансий проверено ИИ-фильтром по стоп-словам. */
  aiChecked?: number;
  /** Сколько вакансий ИИ отклонил. */
  aiRejected?: number;
  /** Сколько вакансий не удалось проверить из-за сбоя ИИ. */
  aiErrors?: number;
  /** Сколько вакансий получили полный текст при детальном парсинге. */
  aiParsed?: number;
  /** Сколько вакансий прошли детальный ИИ-анализ. */
  aiAnalyzed?: number;
}

/** Задача очереди в доменном виде. */
export interface Job {
  id: number;
  type: JobType;
  status: JobStatus;
  resumeId: number | null;
  searchPeriod: number | null;
  progress: number;
  /** Текущая поисковая фраза; null — ещё не задана. */
  currentPhrase: string | null;
  /** Всего страниц выдачи по текущей фразе; null — ещё не определено. */
  totalPages: number | null;
  /** Сколько страниц уже обработано по текущей фразе. */
  processedPages: number;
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
  current_phrase: string | null;
  total_pages: number | null;
  processed_pages: number;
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
  'current_phrase',
  'total_pages',
  'processed_pages',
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
    currentPhrase: row.current_phrase,
    totalPages: row.total_pages === null ? null : Number(row.total_pages),
    processedPages: Number(row.processed_pages),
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

/** Последняя созданная задача (максимальный id) или null, если очередь пуста. */
export function getLatestJob(): Job | null {
  const row = getDb()
    .prepare(`SELECT ${JOB_COLUMNS} FROM jobs ORDER BY id DESC LIMIT 1`)
    .get() as unknown as JobRow | undefined;

  return row ? toJob(row) : null;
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

/** true, если прямо сейчас выполняется задача (`running`). */
export function hasRunningJob(): boolean {
  const row = getDb()
    .prepare("SELECT id FROM jobs WHERE status = 'running' LIMIT 1")
    .get();

  return row !== undefined;
}

/** true, если по резюме прямо сейчас выполняется задача (`running`). */
export function hasRunningJobForResume(resumeId: number): boolean {
  const row = getDb()
    .prepare("SELECT id FROM jobs WHERE resume_id = ? AND status = 'running' LIMIT 1")
    .get(resumeId);

  return row !== undefined;
}

/**
 * Удаляет все незапущенные и завершённые задачи резюме (`running` не трогает).
 * Возвращает число удалённых строк.
 */
export function deleteJobsByResume(resumeId: number): number {
  const result = getDb()
    .prepare("DELETE FROM jobs WHERE resume_id = ? AND status <> 'running'")
    .run(resumeId);

  return Number(result.changes);
}

/** Первая задача в очереди (FIFO, старые сверху) или null, если очередь пуста. */
export function getNextQueuedJob(): Job | null {
  const row = getDb()
    .prepare(`SELECT ${JOB_COLUMNS} FROM jobs WHERE status = 'queued' ORDER BY id ASC LIMIT 1`)
    .get() as unknown as JobRow | undefined;

  return row ? toJob(row) : null;
}

/**
 * Переводит задачу `queued` → `running` и фиксирует `started_at`.
 * Возвращает false, если задачу уже забрал другой запуск (гонка).
 */
export function startJob(id: number): boolean {
  const result = getDb()
    .prepare(
      `UPDATE jobs
       SET status = 'running',
           started_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'),
           progress = 0,
           error_message = NULL
       WHERE id = ? AND status = 'queued'`,
    )
    .run(id);

  return Number(result.changes) > 0;
}

/** Сохраняет счётчики выполнения задачи (`stats` в виде JSON). */
export function updateJobStats(id: number, stats: JobStats): void {
  getDb()
    .prepare('UPDATE jobs SET stats = ? WHERE id = ?')
    .run(JSON.stringify(stats), id);
}

/** Финальные статусы задачи. */
export type JobFinalStatus = 'succeeded' | 'partial' | 'failed';

/**
 * Завершает задачу: фиксирует статус, статистику и время окончания.
 * Успешная задача получает прогресс 100; у остальных прогресс не понижается.
 */
export function finishJob(
  id: number,
  status: JobFinalStatus,
  errorMessage: string | null = null,
  stats?: JobStats,
): void {
  getDb()
    .prepare(
      `UPDATE jobs
       SET status = ?,
           progress = COALESCE(?, progress),
           error_message = ?,
           stats = COALESCE(?, stats),
           finished_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
       WHERE id = ?`,
    )
    .run(
      status,
      status === 'succeeded' ? 100 : null,
      errorMessage,
      stats ? JSON.stringify(stats) : null,
      id,
    );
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

export interface UpdateJobProgressInput {
  /** Поисковая фраза, которая обрабатывается сейчас. */
  currentPhrase?: string | null;
  /** Сколько всего страниц выдачи у текущей фразы; null — ещё не определено. */
  totalPages?: number | null;
  /** Сколько страниц текущей фразы уже обработано. */
  processedPages?: number;
  /** Общий прогресс задачи в процентах, 0..100. */
  progress?: number;
}

/**
 * Обновляет постраничный прогресс задачи. Парсер вызывает её после каждой
 * обработанной страницы, чтобы панель видела текущую фразу и счётчики.
 * Возвращает обновлённую задачу или null, если записи нет.
 */
export function updateJobProgress(id: number, input: UpdateJobProgressInput): Job | null {
  const sets: string[] = [];
  const params: Array<string | number | null> = [];

  if (input.currentPhrase !== undefined) {
    sets.push('current_phrase = ?');
    params.push(input.currentPhrase);
  }

  if (input.totalPages !== undefined) {
    sets.push('total_pages = ?');
    params.push(input.totalPages);
  }

  if (input.processedPages !== undefined) {
    sets.push('processed_pages = ?');
    params.push(input.processedPages);
  }

  if (input.progress !== undefined) {
    sets.push('progress = ?');
    params.push(input.progress);
  }

  if (sets.length > 0) {
    getDb()
      .prepare(`UPDATE jobs SET ${sets.join(', ')} WHERE id = ?`)
      .run(...params, id);
  }

  return getJobById(id);
}

/** Результат удаления задачи. */
export type DeleteJobResult = 'deleted' | 'not_found';

/**
 * Удаляет задачу любого статуса.
 * Для `running` запись удаляется сразу; выполняющийся обработчик видит, что записи нет,
 * и его последующие обновления прогресса/статуса становятся no-op.
 */
export function deleteJob(id: number): DeleteJobResult {
  const result = getDb().prepare('DELETE FROM jobs WHERE id = ?').run(id);

  return Number(result.changes) > 0 ? 'deleted' : 'not_found';
}

/** Результат отмены задачи. */
export type CancelJobResult = 'cancelled' | 'not_found' | 'not_cancellable';

/**
 * Отменяет задачу, которая ещё не начиналась (`queued`).
 * Начатую или завершённую задачу отменить нельзя — вернётся `not_cancellable`.
 */
export function cancelJob(id: number): CancelJobResult {
  const job = getJobById(id);

  if (!job) {
    return 'not_found';
  }

  if (job.status !== 'queued') {
    return 'not_cancellable';
  }

  getDb()
    .prepare(
      `UPDATE jobs
       SET status = 'cancelled',
           finished_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'),
           error_message = 'Отменено пользователем'
       WHERE id = ? AND status = 'queued'`,
    )
    .run(id);

  return 'cancelled';
}
