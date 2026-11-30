import type { DashboardStats, JobStatus, JobType } from '@shared';
import { Briefcase, FileText, History, RefreshCw, Send, Sparkles, Star } from 'lucide-react';
import { type ComponentType, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { cn } from '@/lib/utils';
import { formatDateTime } from '@/shared/lib/format-date';
import { Button } from '@/shared/ui/button';

import { dashboardService } from '../api/dashboard.service';

/** Интервал автообновления показателей дашборда. */
const REFRESH_INTERVAL_MS = 30_000;

/** Описание счётчика на карточке дашборда. */
interface MetricCard {
  key: string;
  title: string;
  value: number;
  hint: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  /** Классы рамки и фона карточки. */
  cardClass: string;
  /** Классы квадрата с иконкой. */
  iconClass: string;
}

/** Подписи типов задач очереди. */
const JOB_TYPE_LABELS: Record<JobType, string> = {
  vacancy_search: 'Поиск вакансий',
  vacancy_ai_filter: 'ИИ-фильтрация по стоп-словам',
  vacancy_ai_analysis: 'Детальный ИИ-анализ',
};

/** Подписи статусов задачи. */
const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  queued: 'В очереди',
  running: 'Выполняется',
  succeeded: 'Завершена',
  partial: 'Завершена частично',
  failed: 'Ошибка',
  cancelled: 'Отменена',
};

/** Цвета бейджа статуса задачи. */
const JOB_STATUS_CLASSES: Record<JobStatus, string> = {
  queued: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  running: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  succeeded: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  partial: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  failed: 'bg-destructive/10 text-destructive',
  cancelled: 'bg-muted text-muted-foreground',
};

/** Форматирует счётчик для интерфейса. */
function formatCount(value: number): string {
  return value.toLocaleString('ru-RU');
}

/** Собирает список карточек из ответа сервера. */
function buildMetrics(stats: DashboardStats): MetricCard[] {
  return [
    {
      key: 'vacancies',
      title: 'Всего загружено вакансий',
      value: stats.totalVacancies,
      hint: 'Собрано с hh.ru',
      to: '/vacancies/list',
      icon: Briefcase,
      cardClass:
        'border-sky-200/70 bg-sky-50/60 hover:bg-sky-50 dark:border-sky-500/20 dark:bg-sky-500/5 dark:hover:bg-sky-500/10',
      iconClass: 'bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300',
    },
    {
      key: 'resumes',
      title: 'Всего резюме',
      value: stats.totalResumes,
      hint: 'Активные профили',
      to: '/resume/list',
      icon: FileText,
      cardClass:
        'border-violet-200/70 bg-violet-50/60 hover:bg-violet-50 dark:border-violet-500/20 dark:bg-violet-500/5 dark:hover:bg-violet-500/10',
      iconClass: 'bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
    },
    {
      key: 'selected',
      title: 'Всего отобрано вакансий',
      value: stats.totalSelected,
      hint: 'Прошли детальный анализ',
      to: '/vacancies/suitable',
      icon: Star,
      cardClass:
        'border-emerald-200/70 bg-emerald-50/60 hover:bg-emerald-50 dark:border-emerald-500/20 dark:bg-emerald-500/5 dark:hover:bg-emerald-500/10',
      iconClass: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    {
      key: 'applied',
      title: 'Всего откликнутых вакансий',
      value: stats.totalApplied,
      hint: 'Отмечены как «Откликнулись»',
      to: '/vacancies/applied',
      icon: Send,
      cardClass:
        'border-teal-200/70 bg-teal-50/60 hover:bg-teal-50 dark:border-teal-500/20 dark:bg-teal-500/5 dark:hover:bg-teal-500/10',
      iconClass: 'bg-teal-100 text-teal-600 dark:bg-teal-500/15 dark:text-teal-300',
    },
    {
      key: 'new',
      title: 'Новые подходящие вакансии',
      value: stats.newSelected,
      hint: 'Отобраны, решения ещё нет',
      to: '/vacancies/suitable',
      icon: Sparkles,
      cardClass:
        'border-amber-200/70 bg-amber-50/60 hover:bg-amber-50 dark:border-amber-500/20 dark:bg-amber-500/5 dark:hover:bg-amber-500/10',
      iconClass: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    },
  ];
}

/** Карточка-заглушка на время первой загрузки. */
function MetricSkeleton() {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
      <div className="mt-3 h-7 w-1/3 animate-pulse rounded bg-muted" />
      <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-muted" />
    </div>
  );
}

export function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [isRefreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Загружает показатели; `silent` — фоновое обновление без экрана загрузки. */
  const load = useCallback(async (silent: boolean): Promise<void> => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const result = await dashboardService.getStats();

      setStats(result);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось загрузить показатели');
    } finally {
      if (silent) {
        setRefreshing(false);
      } else {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void load(false);
    const timer = setInterval(() => void load(true), REFRESH_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [load]);

  const metrics = stats ? buildMetrics(stats) : [];
  const lastJob = stats?.lastJob ?? null;

  return (
    <section className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">Дашборд</h1>
          <p className="text-sm text-muted-foreground">
            Сводка по резюме, вакансиям и задачам сбора. Данные обновляются каждые 30 секунд.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">
            Обновлено: {stats ? formatDateTime(stats.generatedAt) : '—'}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void load(true)}
            disabled={isRefreshing}
          >
            <RefreshCw className={cn('size-4', isRefreshing && 'animate-spin')} />
            Обновить
          </Button>
        </div>
      </div>

      {error !== null && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void load(false)}>
            Повторить
          </Button>
        </div>
      )}

      {isLoading && !stats ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 5 }, (_, index) => (
            <MetricSkeleton key={index} />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {metrics.map((metric) => {
            const Icon = metric.icon;

            return (
              <Link
                key={metric.key}
                to={metric.to}
                className={cn(
                  'group rounded-xl border p-4 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md',
                  metric.cardClass,
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm text-muted-foreground">{metric.title}</p>
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-lg',
                      metric.iconClass,
                    )}
                  >
                    <Icon className="size-5" />
                  </span>
                </div>
                <p className="mt-2 text-3xl font-semibold tracking-tight">
                  {formatCount(metric.value)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{metric.hint}</p>
              </Link>
            );
          })}

          <Link
            to="/vacancies/jobs"
            className="group rounded-xl border border-indigo-200/70 bg-indigo-50/60 p-4 shadow-xs transition hover:-translate-y-0.5 hover:bg-indigo-50 hover:shadow-md dark:border-indigo-500/20 dark:bg-indigo-500/5 dark:hover:bg-indigo-500/10"
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm text-muted-foreground">Последний запуск задачи</p>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                <History className="size-5" />
              </span>
            </div>

            {lastJob ? (
              <>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-lg font-semibold tracking-tight">
                    {JOB_TYPE_LABELS[lastJob.type]}
                  </span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-xs font-medium',
                      JOB_STATUS_CLASSES[lastJob.status],
                    )}
                  >
                    {JOB_STATUS_LABELS[lastJob.status]}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Задача #{lastJob.id} · запущена {formatDateTime(lastJob.createdAt)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Завершена: {formatDateTime(lastJob.finishedAt)}
                </p>
              </>
            ) : (
              <>
                <p className="mt-2 text-3xl font-semibold tracking-tight">—</p>
                <p className="mt-1 text-xs text-muted-foreground">Задачи ещё не запускались</p>
              </>
            )}
          </Link>
        </div>
      )}
    </section>
  );
}
