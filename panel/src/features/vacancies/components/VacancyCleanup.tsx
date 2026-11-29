import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { fetchResumes } from '@/features/resumes/store/resumeSlice';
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

import { vacancyService } from '../api/vacancy.service';

export function VacancyCleanup() {
  const dispatch = useAppDispatch();
  const { items, status, error } = useAppSelector((state) => state.resumes);

  /** ID выбранного резюме в виде строки — формат значения Radix Select. */
  const [resumeId, setResumeId] = useState<string>('');
  const [isSubmitting, setSubmitting] = useState(false);
  const [cleanupError, setCleanupError] = useState<string | null>(null);
  const [isConfirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    // Очистка доступна и для архивных резюме — вакансии у них тоже могли остаться.
    void dispatch(fetchResumes({ withArchive: true }));
  }, [dispatch]);

  const isResumeSelected = resumeId !== '';

  async function handleCleanup() {
    const id = Number(resumeId);

    if (!Number.isInteger(id) || id <= 0 || isSubmitting) {
      return;
    }

    setSubmitting(true);
    setCleanupError(null);

    try {
      const result = await vacancyService.cleanupVacancies(id);

      setConfirmOpen(false);
      toast.success(
        `Удалено: файлов ${result.removedFiles}, вакансий ${result.removedVacancies}, задач ${result.removedJobs}`,
      );
    } catch (cause) {
      setCleanupError(
        cause instanceof Error ? cause.message : 'Не удалось очистить вакансии',
      );
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Очистка вакансий</h1>
        <p className="text-sm text-muted-foreground">
          Удаляет найденные вакансии, связанные с выбранным резюме, и задачи их поиска.
        </p>
      </div>

      <div className="space-y-4 rounded-xl border bg-card p-4 shadow-xs">
        <div className="space-y-1.5">
          <label className="text-sm font-medium" htmlFor="vacancy-cleanup-resume">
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
              Резюме нет. Добавьте резюме, чтобы очищать найденные по нему вакансии.
            </p>
          )}

          {items.length > 0 && (
            <Select value={resumeId} onValueChange={setResumeId}>
              <SelectTrigger id="vacancy-cleanup-resume" className="w-full">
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

        <Button
          type="button"
          variant="destructive"
          disabled={!isResumeSelected || isSubmitting}
          onClick={() => setConfirmOpen(true)}
        >
          Очистить найденные вакансии
        </Button>

        {cleanupError && <p className="text-sm text-destructive">{cleanupError}</p>}

        {!isResumeSelected && (
          <p className="text-xs text-muted-foreground">
            Чтобы очистить вакансии, выберите резюме.
          </p>
        )}
      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Очистка вакансий</DialogTitle>
            <DialogDescription>
              Вы действительно хотите удалить все вакансии по этому резюме?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setConfirmOpen(false)}
            >
              Отмена
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isSubmitting}
              onClick={() => void handleCleanup()}
            >
              Удалить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
