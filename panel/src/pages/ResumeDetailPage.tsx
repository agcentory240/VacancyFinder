import { Fragment, useEffect } from 'react';
import { Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { fetchResumeById } from '@/features/resumes/store/resumeSlice';
import { Button } from '@/shared/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs';

/** Табы детальной страницы: значение таба и сегмент URL после ID. */
const tabs = [
  { value: 'main', label: 'Главная', segment: '' },
  { value: 'personal', label: 'Персональные данные', segment: 'personal' },
  { value: 'about', label: 'Обо мне', segment: 'about' },
  { value: 'experience', label: 'Опыт', segment: 'experience' },
  { value: 'skills', label: 'Навыки', segment: 'skills' },
  { value: 'languages', label: 'Языки', segment: 'languages' },
  { value: 'education', label: 'Образование', segment: 'education' },
  { value: 'courses', label: 'Повышение квалификации', segment: 'courses' },
  { value: 'projects', label: 'Проекты', segment: 'projects' },
  { value: 'stats', label: 'Статистика', segment: 'stats' },
  { value: 'browser', label: 'Настройки браузера', segment: 'browser' },
  { value: 'search', label: 'Настройки поиска', segment: 'search' },
] as const;

export function ResumeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();

  const { detail, detailStatus, detailError } = useAppSelector((state) => state.resumes);

  const resumeId = Number(id);

  useEffect(() => {
    if (Number.isInteger(resumeId) && resumeId > 0) {
      void dispatch(fetchResumeById(resumeId));
    }
  }, [dispatch, resumeId]);

  const lastSegment = location.pathname.split('/').pop() ?? '';
  const requestedTab = lastSegment === id ? 'main' : lastSegment;
  const activeTab = tabs.some((tab) => tab.value === requestedTab) ? requestedTab : 'main';

  const handleTabChange = (value: string) => {
    const tab = tabs.find((item) => item.value === value);

    if (!tab) {
      return;
    }

    const base = `/resume/${id}`;
    navigate(tab.segment ? `${base}/${tab.segment}` : base);
  };

  const isLoading = detailStatus === 'loading' || detailStatus === 'idle';
  const resume = detail && detail.id === resumeId ? detail : null;

  return (
    <section className="flex h-full min-h-0 flex-col gap-4 p-6">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Резюме</h1>
          <span className="text-sm text-muted-foreground">ID: {id}</span>
          {resume ? <span className="text-sm font-bold">{resume.name}</span> : null}
        </div>

        <div>
          <Button variant="ghost" size="sm" onClick={() => navigate('/resume/list')}>
            Назад к списку
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-xl border bg-card p-4 shadow-xs">
          <p className="text-sm text-muted-foreground">Загрузка резюме…</p>
        </div>
      ) : null}

      {detailStatus === 'failed' ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-card p-4 shadow-xs">
          <p className="text-sm text-destructive">
            {detailError ?? 'Не удалось загрузить резюме'}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void dispatch(fetchResumeById(resumeId))}
          >
            Повторить
          </Button>
        </div>
      ) : null}

      {resume ? (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <Tabs
            value={activeTab}
            onValueChange={handleTabChange}
            orientation="vertical"
            className="flex min-h-0 flex-1 flex-row items-stretch gap-4"
          >
            <div className="w-64 shrink-0 rounded-xl border bg-card p-2 shadow-xs">
              <TabsList className="flex h-auto w-full flex-col items-stretch justify-start gap-1 bg-transparent p-0">
                {tabs.map((tab) => (
                  <Fragment key={tab.value}>
                    {tab.value === 'main' ||
                    tab.value === 'stats' ||
                    tab.value === 'browser' ||
                    tab.value === 'search' ? (
                      <div role="separator" className="my-1 h-px w-full shrink-0 bg-border" />
                    ) : null}
                    <TabsTrigger
                      value={tab.value}
                      className="h-auto w-full flex-none justify-start whitespace-normal px-3 py-2 text-left"
                    >
                      {tab.label}
                    </TabsTrigger>
                  </Fragment>
                ))}
              </TabsList>
            </div>

            <div className="min-h-0 flex-1 overflow-auto rounded-xl border bg-card p-4 shadow-xs">
              <Outlet />
            </div>
          </Tabs>
        </div>
      ) : null}
    </section>
  );
}
