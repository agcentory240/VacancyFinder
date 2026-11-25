import { useEffect } from 'react';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';
import { Switch } from '@/shared/ui/switch';

import { fetchResumes, setShowArchive } from '../store/resumeSlice';
import { ResumeItem } from './ResumeItem';

export function ResumeList() {
  const dispatch = useAppDispatch();
  const { items, status, error, showArchive } = useAppSelector((state) => state.resumes);

  useEffect(() => {
    // Перечитываем список при каждом открытии экрана и при смене фильтра архива.
    void dispatch(fetchResumes({ withArchive: showArchive }));
  }, [dispatch, showArchive]);

  return (
    <section className="space-y-6 p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">Мои резюме</h1>
          <p className="text-sm text-muted-foreground">
            Список резюме, сохранённых в базе VacancyFinder.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2 pt-1">
          <Switch
            id="resumes-show-archive"
            checked={showArchive}
            onCheckedChange={(checked) => dispatch(setShowArchive(checked))}
          />
          <label
            htmlFor="resumes-show-archive"
            className="cursor-pointer text-sm text-muted-foreground"
          >
            Показывать архивные
          </label>
        </div>
      </div>

      {(status === 'idle' || status === 'loading') && (
        <p className="text-sm text-muted-foreground">Загрузка резюме…</p>
      )}

      {status === 'failed' && (
        <div className="space-y-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
          <p className="text-sm text-destructive">
            {error ?? 'Не удалось загрузить список резюме'}
          </p>
          <Button variant="outline" onClick={() => void dispatch(fetchResumes({ withArchive: showArchive }))}>
            Повторить
          </Button>
        </div>
      )}

      {status === 'succeeded' && items.length === 0 && (
        <div className="rounded-xl border bg-card p-4 shadow-xs">
          <p className="text-sm font-medium">Резюме не добавлены</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Добавьте первое резюме, чтобы система могла подбирать вакансии.
          </p>
        </div>
      )}

      {items.length > 0 && (
        <div className="space-y-3">
          {items.map((item) => (
            <ResumeItem key={item.id} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}
