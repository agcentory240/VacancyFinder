import { useEffect } from 'react';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';

import { fetchResumes } from '../store/resumeSlice';
import { ResumeItem } from './ResumeItem';

export function ResumeList() {
  const dispatch = useAppDispatch();
  const { items, status, error } = useAppSelector((state) => state.resumes);

  useEffect(() => {
    // Перечитываем список при каждом открытии экрана: резюме могло быть создано только что.
    void dispatch(fetchResumes());
  }, [dispatch]);

  return (
    <section className="space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Мои резюме</h1>
        <p className="text-sm text-muted-foreground">
          Список резюме, сохранённых в базе VacancyFinder.
        </p>
      </div>

      {(status === 'idle' || status === 'loading') && (
        <p className="text-sm text-muted-foreground">Загрузка резюме…</p>
      )}

      {status === 'failed' && (
        <div className="space-y-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
          <p className="text-sm text-destructive">
            {error ?? 'Не удалось загрузить список резюме'}
          </p>
          <Button variant="outline" onClick={() => void dispatch(fetchResumes())}>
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
