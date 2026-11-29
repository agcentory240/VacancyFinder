import type { Job, JobStatus, JobType } from '@shared';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import { formatDateTime } from '@/shared/lib/format-date';
import { Button } from '@/shared/ui/button';

import { vacancyService } from '../api/vacancy.service';

/** Подписи типов задач. */
const JOB_TYPE_LABELS: Record<JobType, string> = {
  vacancy_search: 'Поиск вакансий',
  vacancy_ai_filter: 'ИИ-фильтрация по стоп-словам',
  vacancy_ai_analysis: 'Детальный анализ вакансий',
};

/** Подписи статусов задачи для пользователя. */
const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  queued: 'в очереди',
  running: 'выполняется',
  succeeded: 'завершена',
  partial: 'завершена частично',
  failed: 'ошибка',
  cancelled: 'отменена',
};

/** Визуальные стили бейджа статуса. */
const JOB_STATUS_CLASSES: Record<JobStatus, string> = {
  queued: 'bg-muted text-muted-foreground',
  running: 'bg-primary/10 text-primary',
  succeeded: 'bg-emerald-100 text-emerald-700',
  partial: 'bg-amber-100 text-amber-700',
  failed: 'bg-destructive/10 text-destructive',
  cancelled: 'bg-muted text-muted-foreground',
};

/** Задача ещё не начиналась: её можно отменить. */
function isNotStarted(job: Job): boolean {
  return job.status === 'queued';
}

/** Удалять можно только незапущенные задачи — то же правило проверяет сервер. */
function isDeletable(job: Job): boolean {
  return job.status === 'queued' || job.status === 'cancelled';
}

/** Задача активна, пока стоит в очереди или выполняется. */
function isActive(job: Job): boolean {
  return job.status === 'queued' || job.status === 'running';
}

/** Период поиска в днях с подписью; null — не задан. */
function formatPeriod(period: Job['searchPeriod']): string {
  if (period === null) {
    return '—';
  }

  return period === 0 ? 'всё время' : `${period} дн.`;
}

export function VacancyJobs() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadJobs = useCallback(async () => {
    try {
      const list = await vacancyService.listJobs();
      setJobs(list);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось загрузить список задач');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  // Пока есть незавершённые задачи — опрашиваем прогресс раз в 3 секунды.
  const hasActive = jobs.some(isActive);

  useEffect(() => {
    if (!hasActive) {
      return;
    }

    const timer = setInterval(() => void loadJobs(), 3000);

    return () => clearInterval(timer);
  }, [hasActive, loadJobs]);

  async function handleCancel(job: Job): Promise<void> {
    setBusyId(job.id);

    try {
      const updated = await vacancyService.cancelJob(job.id);
      setJobs((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(`Задача #${job.id} отменена`);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Не удалось отменить задачу');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(job: Job): Promise<void> {
    setBusyId(job.id);

    try {
      await vacancyService.deleteJob(job.id);
      setJobs((current) => current.filter((item) => item.id !== job.id));
      toast.success(`Задача #${job.id} удалена`);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Не удалось удалить задачу');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Задачи</h1>
        <p className="text-sm text-muted-foreground">
          Очередь длительных операций: статус и прогресс сбора вакансий.
        </p>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Загрузка задач…</p>}

      {error && (
        <div className="space-y-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
          <p className="text-sm text-destructive">{error}</p>
          <Button variant="outline" onClick={() => void loadJobs()}>
            Повторить
          </Button>
        </div>
      )}

      {!isLoading && !error && jobs.length === 0 && (
        <div className="rounded-xl border bg-card p-4 shadow-xs">
          <p className="text-sm font-medium">Задач нет</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Запустите поиск вакансий — задача появится в этом списке.
          </p>
        </div>
      )}

      {jobs.length > 0 && (
        <div className="space-y-3">
          {jobs.map((job) => (
            <article key={job.id} className="space-y-3 rounded-xl border bg-card p-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    Задача #{job.id} · {JOB_TYPE_LABELS[job.type]}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Создана: {formatDateTime(job.createdAt)}
                    {job.startedAt && ` · Начата: ${formatDateTime(job.startedAt)}`}
                    {job.finishedAt && ` · Завершена: ${formatDateTime(job.finishedAt)}`}
                  </p>
                </div>

                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-xs font-medium',
                    JOB_STATUS_CLASSES[job.status],
                  )}
                >
                  {JOB_STATUS_LABELS[job.status]}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Прогресс</span>
                  <span>{job.progress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${job.progress}%` }}
                  />
                </div>
              </div>

              <dl className="grid gap-x-6 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
                <div className="flex justify-between gap-2">
                  <dt>Резюме</dt>
                  <dd>{job.resumeId ?? '—'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Период</dt>
                  <dd>{formatPeriod(job.searchPeriod)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Фраза</dt>
                  <dd className="truncate">{job.currentPhrase ?? '—'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Страницы</dt>
                  <dd>
                    {job.processedPages} из {job.totalPages ?? '?'}
                  </dd>
                </div>
              </dl>

              {job.errorMessage && <p className="text-xs text-destructive">{job.errorMessage}</p>}

              {isDeletable(job) && (
                <div className="flex flex-wrap gap-2">
                  {isNotStarted(job) && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === job.id}
                      onClick={() => void handleCancel(job)}
                    >
                      Отменить
                    </Button>
                  )}

                  {isDeletable(job) && (
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={busyId === job.id}
                      onClick={() => void handleDelete(job)}
                    >
                      Удалить
                    </Button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
