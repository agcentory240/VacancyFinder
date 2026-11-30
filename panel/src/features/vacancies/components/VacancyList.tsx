import type { JobStatus, VacancyListItem, VacancyStatus } from '@shared';
import { VACANCY_STATUSES, VACANCY_SUITABLE_MIN_SCORE } from '@shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { fetchResumes } from '@/features/resumes/store/resumeSlice';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/shared/lib/format-date';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';
import { Switch } from '@/shared/ui/switch';

import { vacancyService } from '../api/vacancy.service';

/** Размер страницы списка: совпадает с дефолтом сервера. */
const PAGE_SIZE = 50;

/** Подписи статусов вакансии из общего справочника. */
const STATUS_LABELS = new Map<string, string>(
  VACANCY_STATUSES.map((status) => [status.code, status.label]),
);

/** Визуальные стили бейджа статуса. */
const STATUS_CLASSES: Record<VacancyStatus, string> = {
  applied: 'bg-emerald-100 text-emerald-700',
  wrong_profile: 'bg-amber-100 text-amber-700',
  ignored: 'bg-muted text-muted-foreground',
  rejected: 'bg-destructive/10 text-destructive',
};

/** Цвет бейджа процента соответствия: зелёный / жёлтый / красный. */
function scoreClass(score: number): string {
  if (score >= 70) {
    return 'bg-emerald-100 text-emerald-700';
  }

  if (score >= VACANCY_SUITABLE_MIN_SCORE) {
    return 'bg-amber-100 text-amber-700';
  }

  return 'bg-destructive/10 text-destructive';
}

/**
 * Свойства списка: `suitableOnly` — только подходящие вакансии (жёлтый/зелёный скор),
 * `appliedOnly` — только вакансии со статусом `applied` («Откликнулись»).
 */
interface VacancyListProps {
  suitableOnly?: boolean;
  appliedOnly?: boolean;
}

/** Финальные статусы задачи: опрос можно прекращать. */
const FINAL_JOB_STATUSES: readonly JobStatus[] = [
  'succeeded',
  'partial',
  'failed',
  'cancelled',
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

export function VacancyList({ suitableOnly = false, appliedOnly = false }: VacancyListProps) {
  /** Минимальный скор выборки; null — без фильтра по скору. */
  const minScore = suitableOnly ? VACANCY_SUITABLE_MIN_SCORE : null;
  /** Показывать отклонённые вакансии; по умолчанию выключено. */
  const [showRejected, setShowRejected] = useState(false);
  /** Показывать только неразмеченные вакансии; по умолчанию включено. */
  const [onlyUnmarked, setOnlyUnmarked] = useState(true);
  /** В списках подходящих и откликов отклонённые не скрываются. */
  const includeRejected = suitableOnly || appliedOnly || showRejected;
  /** Фильтр по неразмеченным применяется только в списке подходящих. */
  const unmarkedOnly = suitableOnly && onlyUnmarked;
  /** Фильтр по статусу: в списке откликов — только `applied`. */
  const statusFilter: VacancyStatus | null = appliedOnly ? 'applied' : null;
  /** id выбранного резюме для фильтра списка; 'all' — все вакансии. */
  const [selectedResumeId, setSelectedResumeId] = useState('all');
  const [items, setItems] = useState<VacancyListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [isLoadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  /** id вакансии, по которой выполняется сохранение решения. */
  const [busyId, setBusyId] = useState<string | null>(null);
  /** Вакансия, для которой открыт диалог подтверждения удаления. */
  const [deleteTarget, setDeleteTarget] = useState<VacancyListItem | null>(null);
  const [isDeleting, setDeleting] = useState(false);
  /** Задача ИИ-фильтрации по стоп-словам; статус обновляется опросом. */
  const [aiJob, setAiJob] = useState<{ id: number; status: JobStatus } | null>(null);
  const [isStartingAiFilter, setStartingAiFilter] = useState(false);
  const [aiFilterError, setAiFilterError] = useState<string | null>(null);
  /** id задачи, по которой уже показано уведомление о завершении. */
  const announcedJobIdRef = useRef<number | null>(null);
  const dispatch = useAppDispatch();
  const { items: resumes } = useAppSelector((state) => state.resumes);
  /** Фильтр списка по резюме: null — все вакансии. */
  const listResumeId = selectedResumeId === 'all' ? null : Number(selectedResumeId);
  const [analysisJob, setAnalysisJob] = useState<{ id: number; status: JobStatus } | null>(null);
  const [isStartingAnalysis, setStartingAnalysis] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  /** id задачи анализа, по которой уже показано уведомление о завершении. */
  const announcedAnalysisJobIdRef = useRef<number | null>(null);

  useEffect(() => {
    void dispatch(fetchResumes({ withArchive: false }));
  }, [dispatch]);

  const loadFirstPage = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await vacancyService.listVacancies(
        PAGE_SIZE,
        null,
        listResumeId,
        minScore,
        includeRejected,
        unmarkedOnly,
        statusFilter,
      );
      setItems(result.items);
      setTotal(result.total);
      setNextCursor(result.nextCursor);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось загрузить список вакансий');
    } finally {
      setLoading(false);
    }
  }, [listResumeId, minScore, includeRejected, unmarkedOnly, statusFilter]);

  useEffect(() => {
    void loadFirstPage();
  }, [loadFirstPage]);

  const aiJobId = aiJob?.id ?? null;
  const isAiFilterRunning = aiJob !== null && !FINAL_JOB_STATUSES.includes(aiJob.status);

  useEffect(() => {
    if (aiJobId === null) {
      return;
    }

    const jobId = aiJobId;
    let cancelled = false;

    async function poll(): Promise<void> {
      try {
        const job = await vacancyService.getJob(jobId);

        if (cancelled) {
          return;
        }

        setAiJob({ id: job.id, status: job.status });

        if (FINAL_JOB_STATUSES.includes(job.status) && announcedJobIdRef.current !== job.id) {
          announcedJobIdRef.current = job.id;

          if (job.status === 'succeeded' || job.status === 'partial') {
            toast.success(job.errorMessage ?? `ИИ-фильтрация завершена, задача #${job.id}`);
          } else {
            toast.error(job.errorMessage ?? `ИИ-фильтрация не выполнена, задача #${job.id}`);
          }

          void loadFirstPage();
        }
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
  }, [aiJobId, loadFirstPage]);

  const analysisJobId = analysisJob?.id ?? null;
  const isAnalysisRunning = analysisJob !== null && !FINAL_JOB_STATUSES.includes(analysisJob.status);

  useEffect(() => {
    if (analysisJobId === null) {
      return;
    }

    const jobId = analysisJobId;
    let cancelled = false;

    async function poll(): Promise<void> {
      try {
        const job = await vacancyService.getJob(jobId);

        if (cancelled) {
          return;
        }

        setAnalysisJob({ id: job.id, status: job.status });

        if (
          FINAL_JOB_STATUSES.includes(job.status) &&
          announcedAnalysisJobIdRef.current !== job.id
        ) {
          announcedAnalysisJobIdRef.current = job.id;

          if (job.status === 'succeeded' || job.status === 'partial') {
            toast.success(job.errorMessage ?? `Детальный анализ завершён, задача #${job.id}`);
          } else {
            toast.error(job.errorMessage ?? `Детальный анализ не выполнен, задача #${job.id}`);
          }

          void loadFirstPage();
        }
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
  }, [analysisJobId, loadFirstPage]);

  async function handleStartAnalysis(): Promise<void> {
    if (isStartingAnalysis || isAnalysisRunning) {
      return;
    }

    const resumeId = Number(selectedResumeId);

    if (selectedResumeId === 'all' || !Number.isInteger(resumeId) || resumeId <= 0) {
      setAnalysisError('Выберите резюме для детального анализа');
      return;
    }

    setStartingAnalysis(true);
    setAnalysisError(null);

    try {
      const result = await vacancyService.startAiAnalysis(resumeId);

      setAnalysisJob({ id: result.jobId, status: result.status });
      toast.success(`Детальный анализ поставлен в очередь, задача #${result.jobId}`);
    } catch (cause) {
      setAnalysisError(
        cause instanceof Error ? cause.message : 'Не удалось запустить детальный анализ',
      );
    } finally {
      setStartingAnalysis(false);
    }
  }

  async function handleStartAiFilter(): Promise<void> {
    if (isStartingAiFilter || isAiFilterRunning) {
      return;
    }

    setStartingAiFilter(true);
    setAiFilterError(null);

    try {
      const result = await vacancyService.startAiFilter();

      setAiJob({ id: result.jobId, status: result.status });
      toast.success(`ИИ-фильтрация поставлена в очередь, задача #${result.jobId}`);
    } catch (cause) {
      setAiFilterError(
        cause instanceof Error ? cause.message : 'Не удалось запустить ИИ-фильтрацию',
      );
    } finally {
      setStartingAiFilter(false);
    }
  }

  /**
   * Сохраняет решение по вакансии. Вакансия помечается просмотренной;
   * при фильтре «только неразмеченные» размеченная вакансия исчезает из списка.
   * Если передан `responseText`, он сохраняется как текст отклика.
   */
  async function handleReview(
    vacancy: VacancyListItem,
    status: VacancyStatus,
    responseText?: string,
  ): Promise<void> {
    if (busyId !== null) {
      return;
    }

    setBusyId(vacancy.id);

    try {
      await vacancyService.updateVacancy(vacancy.id, {
        status,
        viewed: true,
        ...(responseText === undefined ? {} : { response_text: responseText }),
      });

      if (unmarkedOnly || (appliedOnly && status !== 'applied')) {
        setItems((current) => current.filter((item) => item.id !== vacancy.id));
        setTotal((current) => Math.max(0, current - 1));
      } else {
        setItems((current) =>
          current.map((item) =>
            item.id === vacancy.id
              ? { ...item, status, responseText: responseText ?? item.responseText }
              : item,
          ),
        );
      }

      toast.success(`Вакансия ${vacancy.id}: «${STATUS_LABELS.get(status) ?? status}»`);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Не удалось сохранить решение');
    } finally {
      setBusyId(null);
    }
  }

  /** Удаляет вакансию: JSON-файлы артефактов и запись в базе. */
  async function handleDelete(): Promise<void> {
    if (!deleteTarget || isDeleting) {
      return;
    }

    const target = deleteTarget;
    setDeleting(true);

    try {
      const result = await vacancyService.deleteVacancy(target.id);

      setItems((current) => current.filter((item) => item.id !== target.id));
      setTotal((current) => Math.max(0, current - 1));
      setDeleteTarget(null);
      toast.success(
        `Вакансия ${target.id} удалена (файлов: ${result.removedFiles}, записей: ${result.removedVacancies})`,
      );
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Не удалось удалить вакансию');
    } finally {
      setDeleting(false);
    }
  }

  async function handleLoadMore(): Promise<void> {
    if (!nextCursor || isLoadingMore) {
      return;
    }

    setLoadingMore(true);
    setLoadMoreError(null);

    try {
      const result = await vacancyService.listVacancies(
        PAGE_SIZE,
        nextCursor,
        listResumeId,
        minScore,
        includeRejected,
        unmarkedOnly,
        statusFilter,
      );
      setItems((current) => [...current, ...result.items]);
      setTotal(result.total);
      setNextCursor(result.nextCursor);
    } catch (cause) {
      setLoadMoreError(
        cause instanceof Error ? cause.message : 'Не удалось загрузить следующую страницу',
      );
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            {appliedOnly
              ? 'Я откликнулся на эти вакансии'
              : suitableOnly
                ? 'Подходящие найденные вакансии'
                : 'Все найденные вакансии'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {appliedOnly
              ? 'Вакансии со статусом «Откликнулись»: свежие сверху. При выборе резюме показываются только его вакансии.'
              : suitableOnly
                ? `Вакансии с процентом соответствия ${VACANCY_SUITABLE_MIN_SCORE}% и выше: свежие сверху. При выборе резюме показываются только его вакансии.`
                : 'Вакансии, собранные парсером: свежие сверху. При выборе резюме показываются только его вакансии.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!suitableOnly && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Switch
                checked={showRejected}
                onCheckedChange={setShowRejected}
                aria-label="Показывать отклонённые"
              />
              Показывать отклонённые
            </label>
          )}

          {suitableOnly && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Switch
                checked={onlyUnmarked}
                onCheckedChange={setOnlyUnmarked}
                aria-label="Показывать только неразмеченные"
              />
              Показывать только неразмеченные
            </label>
          )}

          <Select value={selectedResumeId} onValueChange={setSelectedResumeId}>
            <SelectTrigger className="w-[220px]" aria-label="Фильтр по резюме">
              <SelectValue placeholder="Все резюме" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Все резюме</SelectItem>
              {resumes.map((resume) => (
                <SelectItem key={resume.id} value={String(resume.id)}>
                  {resume.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            disabled={
              isLoading ||
              isStartingAnalysis ||
              isAnalysisRunning ||
              isAiFilterRunning ||
              resumes.length === 0 ||
              selectedResumeId === 'all'
            }
            onClick={() => void handleStartAnalysis()}
          >
            {isAnalysisRunning ? 'Анализирует…' : 'Детальный анализ'}
          </Button>

          <Button
            variant="outline"
            disabled={isLoading || isStartingAiFilter || isAiFilterRunning || isAnalysisRunning}
            onClick={() => void handleStartAiFilter()}
          >
            {isAiFilterRunning ? 'ИИ фильтрует…' : 'Отфильтровать по стоп словам'}
          </Button>

          <Button variant="outline" disabled={isLoading} onClick={() => void loadFirstPage()}>
            Обновить
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-xs">
        <p className="text-sm text-muted-foreground">
          {selectedResumeId === 'all'
            ? appliedOnly
              ? 'Показаны все отклики'
              : suitableOnly
                ? 'Показаны все подходящие вакансии'
                : 'Показаны все вакансии'
            : 'Показаны вакансии выбранного резюме'}
        </p>

        <p className="text-sm text-muted-foreground">
          Показано {items.length} из {total}
        </p>
      </div>

      {(aiJob || aiFilterError || analysisJob || analysisError) && (
        <div className="space-y-1">
          {aiJob && (
            <p className="text-sm text-muted-foreground">
              Задача ИИ-фильтрации #{aiJob.id}: {JOB_STATUS_LABELS[aiJob.status]}
            </p>
          )}
          {analysisJob && (
            <p className="text-sm text-muted-foreground">
              Задача детального анализа #{analysisJob.id}: {JOB_STATUS_LABELS[analysisJob.status]}
            </p>
          )}
          {aiFilterError && <p className="text-sm text-destructive">{aiFilterError}</p>}
          {analysisError && <p className="text-sm text-destructive">{analysisError}</p>}
        </div>
      )}

      {isLoading && <p className="text-sm text-muted-foreground">Загрузка вакансий…</p>}

      {error && (
        <div className="space-y-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
          <p className="text-sm text-destructive">{error}</p>
          <Button variant="outline" onClick={() => void loadFirstPage()}>
            Повторить
          </Button>
        </div>
      )}

      {!isLoading && !error && items.length === 0 && (
        <div className="rounded-xl border bg-card p-4 shadow-xs">
          <p className="text-sm font-medium">Вакансий нет</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {appliedOnly
              ? 'Откликов нет. Отметьте вакансию кнопкой «Пометить откликнувшимся» в списке вакансий — она появится здесь.'
              : selectedResumeId === 'all'
                ? suitableOnly
                  ? `Подходящих вакансий нет. Запустите детальный анализ вакансий — вакансии со скором ${VACANCY_SUITABLE_MIN_SCORE}% и выше появятся в этом списке.`
                  : 'Запустите поиск вакансий — все найденные вакансии появятся в этом списке.'
                : 'По выбранному резюме вакансии не найдены. Запустите поиск или выберите другое резюме.'}
          </p>
        </div>
      )}

      {items.length > 0 && (
        <div className="space-y-3">
          {items.map((vacancy) => (
            <article
              key={vacancy.id}
              className="space-y-3 rounded-xl border bg-card p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-medium">{vacancy.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {vacancy.company ?? 'Компания не указана'} · ID {vacancy.id}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {vacancy.aiScore !== null && (
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                        scoreClass(vacancy.aiScore),
                      )}
                    >
                      {vacancy.aiScore}%
                    </span>
                  )}

                  {vacancy.status ? (
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-xs font-medium',
                        STATUS_CLASSES[vacancy.status],
                      )}
                    >
                      {STATUS_LABELS.get(vacancy.status) ?? vacancy.status}
                    </span>
                  ) : (
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                      Не размечено
                    </span>
                  )}
                </div>
              </div>

              {vacancy.description && (
                <p className="line-clamp-3 whitespace-pre-line text-xs text-muted-foreground">
                  {vacancy.description}
                </p>
              )}

              {vacancy.responseText && (
                <div className="space-y-1 rounded-md border bg-muted/40 p-3 text-xs">
                  <p className="font-medium">Текст отклика:</p>
                  <p className="whitespace-pre-line text-muted-foreground">
                    {vacancy.responseText}
                  </p>
                </div>
              )}

              <div className="space-y-1 text-xs text-muted-foreground">
                <p>Ответ ИИ: {vacancy.aiReason ?? 'ещё не проверялась'}</p>
                <p className="whitespace-pre-line">
                  Детальный анализ: {vacancy.aiAnalysis ?? 'ещё не выполнялся'}
                </p>
                {vacancy.parsedAt && <p>Спарсена: {formatDateTime(vacancy.parsedAt)}</p>}
              </div>

              {vacancy.url && (
                <a
                  className="inline-block break-all text-sm font-medium text-primary underline-offset-4 hover:underline"
                  href={vacancy.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {vacancy.url}
                </a>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="bg-emerald-600 text-white shadow-xs hover:bg-emerald-700"
                  onClick={() => toast.info('Составление отклика в разработке')}
                >
                  Составить отклик
                </Button>

                <Button
                  type="button"
                  size="sm"
                  className="bg-sky-600 text-white shadow-xs hover:bg-sky-700"
                  disabled={busyId === vacancy.id}
                  onClick={() =>
                    void handleReview(vacancy, 'applied', 'Помечен откликнувшимся без отклика')
                  }
                >
                  Пометить откликнувшимся
                </Button>

                {vacancy.status !== 'ignored' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="border-muted-foreground/30 bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                    disabled={busyId === vacancy.id}
                    onClick={() => void handleReview(vacancy, 'ignored')}
                  >
                    Не учитывать
                  </Button>
                )}

                {vacancy.status !== 'wrong_profile' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-200 hover:text-amber-900"
                    disabled={busyId === vacancy.id}
                    onClick={() => void handleReview(vacancy, 'wrong_profile')}
                  >
                    Не тот профиль
                  </Button>
                )}

                <Button
                  variant="destructive"
                  size="sm"
                  disabled={isDeleting}
                  onClick={() => setDeleteTarget(vacancy)}
                >
                  Удалить
                </Button>
              </div>
            </article>
          ))}

          {loadMoreError && <p className="text-sm text-destructive">{loadMoreError}</p>}

          {nextCursor && (
            <Button
              variant="outline"
              disabled={isLoadingMore}
              onClick={() => void handleLoadMore()}
            >
              {isLoadingMore ? 'Загрузка…' : 'Показать ещё'}
            </Button>
          )}
        </div>
      )}

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isDeleting) {
            setDeleteTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Удаление вакансии</DialogTitle>
            <DialogDescription>
              Удалить вакансию «{deleteTarget?.name ?? ''}» (ID {deleteTarget?.id ?? ''})?
              JSON-файл и запись в базе будут удалены без возможности восстановления.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
            >
              Отмена
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={() => void handleDelete()}
            >
              {isDeleting ? 'Удаление…' : 'Удалить'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
