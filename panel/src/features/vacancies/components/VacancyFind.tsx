import type { JobStatus, VacancySearchPeriod } from '@shared';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { fetchResumes } from '@/features/resumes/store/resumeSlice';
import { Button } from '@/shared/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';

import { vacancyService } from '../api/vacancy.service';

const SEARCH_BUTTONS: { searchPeriod: VacancySearchPeriod; label: string }[] = [
  { searchPeriod: 0, label: 'Искать за всё время' },
  { searchPeriod: 7, label: 'Искать за прошедшую неделю' },
  { searchPeriod: 3, label: 'Искать за 3 дня' },
  { searchPeriod: 1, label: 'Искать за сутки' },
];

/** Подписи статусов задачи для пользователя. */
const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  queued: 'в очереди',
  running: 'выполняется',
  succeeded: 'завершена',
  partial: 'завершена частично',
  failed: 'ошибка',
  cancelled: 'отменена',
};

export function VacancyFind() {
  const dispatch = useAppDispatch();
  const { items, status, error } = useAppSelector((state) => state.resumes);

  /** ID выбранного резюме в виде строки — формат значения Radix Select. */
  const [resumeId, setResumeId] = useState<string>('');
  const [isSubmitting, setSubmitting] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  /** Активная задача поиска; статус обновляется опросом GET /jobs/:id. */
  const [activeJob, setActiveJob] = useState<{ id: number; status: JobStatus } | null>(null);

  useEffect(() => {
    // Для поиска вакансий нужны только активные резюме.
    void dispatch(fetchResumes({ withArchive: false }));
  }, [dispatch]);

  const activeJobId = activeJob?.id ?? null;

  useEffect(() => {
    if (activeJobId === null) {
      return;
    }

    const jobId: number = activeJobId;
    let cancelled = false;

    async function poll(): Promise<void> {
      try {
        const job = await vacancyService.getJob(jobId);

        if (cancelled) {
          return;
        }

        setActiveJob((current) =>
          current && current.id === job.id ? { id: job.id, status: job.status } : current,
        );
      } catch {
        // Сбой опроса не критичен — повторим на следующем интервале.
      }
    }

    void poll();
    const timer = setInterval(() => void poll(), 3000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeJobId]);

  const isResumeSelected = resumeId !== '';

  async function handleSearch(searchPeriod: VacancySearchPeriod) {
    const id = Number(resumeId);

    if (!Number.isInteger(id) || id <= 0 || isSubmitting) {
      return;
    }

    setSubmitting(true);
    setSearchError(null);

    try {
      const result = await vacancyService.startSearch(id, searchPeriod);

      setActiveJob({ id: result.jobId, status: result.status });
      toast.success(`Поиск поставлен в очередь, задача #${result.jobId}`);
    } catch (cause) {
      setSearchError(
        cause instanceof Error ? cause.message : 'Не удалось запустить поиск вакансий',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Искать вакансии</h1>
        <p className="text-sm text-muted-foreground">
          Выберите резюме и период, за который нужно собрать вакансии.
        </p>
      </div>

      <div className="space-y-4 rounded-xl border bg-card p-4 shadow-xs">
        <div className="space-y-1.5">
          <label className="text-sm font-medium" htmlFor="vacancy-find-resume">
            Резюме
          </label>

          {(status === 'idle' || status === 'loading') && (
            <p className="text-sm text-muted-foreground">Загрузка резюме…</p>
          )}

          {status === 'failed' && (
            <p className="text-sm text-destructive">
              {error ?? 'Не удалось загрузить список резюме'}
            </p>
          )}

          {status === 'succeeded' && items.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Активных резюме нет. Добавьте резюме, чтобы запускать поиск вакансий.
            </p>
          )}

          {items.length > 0 && (
            <Select value={resumeId} onValueChange={setResumeId}>
              <SelectTrigger id="vacancy-find-resume" className="w-full">
                <SelectValue placeholder="Выберите резюме" />
              </SelectTrigger>
              <SelectContent>
                {items.map((item) => (
                  <SelectItem key={item.id} value={String(item.id)}>
                    <span className="flex w-full items-center justify-between gap-3">
                      <span className="truncate">{item.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        ID {item.id}
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {SEARCH_BUTTONS.map(({ searchPeriod, label }) => (
            <Button
              key={searchPeriod}
              type="button"
              variant="outline"
              disabled={!isResumeSelected || isSubmitting}
              onClick={() => void handleSearch(searchPeriod)}
            >
              {label}
            </Button>
          ))}
        </div>

        {searchError && <p className="text-sm text-destructive">{searchError}</p>}

        {activeJob && (
          <p className="text-sm text-muted-foreground">
            Задача #{activeJob.id}: {JOB_STATUS_LABELS[activeJob.status]}
          </p>
        )}

        {!isResumeSelected && (
          <p className="text-xs text-muted-foreground">
            Чтобы запустить поиск, выберите резюме.
          </p>
        )}
      </div>
    </section>
  );
}
