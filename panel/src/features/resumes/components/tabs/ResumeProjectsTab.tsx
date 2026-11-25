import type { ResumeProject, ResumeProjectInput } from '@shared';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { Markdown } from '@/shared/ui/markdown';
import { cn } from '@/lib/utils';

import {
  clearProjectsError,
  fetchResumeProjects,
  saveResumeProjects,
} from '../../store/resumeSlice';

const MAX_AI_DESCRIPTION_LENGTH = 20000;

/** Состояние формы проекта в модальном окне. */
interface ProjectFormState {
  name: string;
  url: string;
  description: string;
  stack: string;
  role: string;
  aiDescription: string;
}

const EMPTY_FORM: ProjectFormState = {
  name: '',
  url: '',
  description: '',
  stack: '',
  role: '',
  aiDescription: '',
};

/** Обрезает значение и превращает пустую строку в null. */
function optionalText(value: string): string | null {
  const trimmed = value.trim();

  return trimmed ? trimmed : null;
}

function toForm(item: ResumeProject): ProjectFormState {
  return {
    name: item.name,
    url: item.url ?? '',
    description: item.description,
    stack: item.stack ?? '',
    role: item.role ?? '',
    aiDescription: item.aiDescription ?? '',
  };
}

function toInput(form: ProjectFormState): ResumeProjectInput {
  return {
    name: form.name.trim(),
    description: form.description.trim(),
    url: optionalText(form.url),
    stack: optionalText(form.stack),
    role: optionalText(form.role),
    aiDescription: optionalText(form.aiDescription),
  };
}

const textareaClassName = cn(
  'flex min-h-20 w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none transition-[color,box-shadow] selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30',
  'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
);

export function ResumeProjectsTab() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const {
    projects,
    projectsResumeId,
    projectsStatus,
    projectsError,
    isSavingProjects,
    saveProjectsError,
  } = useAppSelector((state) => state.resumes);

  const resumeId = Number(id);
  const isValidId = Number.isInteger(resumeId) && resumeId > 0;

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [form, setForm] = useState<ProjectFormState>(EMPTY_FORM);
  const [validationError, setValidationError] = useState<string | null>(null);
  /** Индекс проекта, ожидающего подтверждения удаления; null — диалог закрыт. */
  const [deletingIndex, setDeletingIndex] = useState<number | null>(null);

  useEffect(() => {
    if (isValidId) {
      void dispatch(fetchResumeProjects(resumeId));
    }
  }, [dispatch, isValidId, resumeId]);

  function openCreate() {
    setEditingIndex(null);
    setForm(EMPTY_FORM);
    setValidationError(null);
    dispatch(clearProjectsError());
    setIsDialogOpen(true);
  }

  function openEdit(index: number) {
    const item = projects[index];

    if (!item) {
      return;
    }

    setEditingIndex(index);
    setForm(toForm(item));
    setValidationError(null);
    dispatch(clearProjectsError());
    setIsDialogOpen(true);
  }

  function updateForm(patch: Partial<ProjectFormState>) {
    setForm((prev) => ({ ...prev, ...patch }));
    setValidationError(null);
  }

  /** Отправляет полный список проектов на сервер. Возвращает признак успеха. */
  async function saveList(items: ResumeProjectInput[], message: string): Promise<boolean> {
    if (!isValidId) {
      return false;
    }

    try {
      await dispatch(saveResumeProjects({ id: resumeId, input: { projects: items } })).unwrap();
      toast.success(message);
      return true;
    } catch {
      // Текст ошибки уже в state.resumes.saveProjectsError.
      return false;
    }
  }

  async function handleSubmit() {
    const name = form.name.trim();

    if (!name) {
      setValidationError('Укажите название проекта');
      return;
    }

    const description = form.description.trim();

    if (!description) {
      setValidationError('Укажите описание проекта');
      return;
    }

    if (form.aiDescription.trim().length > MAX_AI_DESCRIPTION_LENGTH) {
      setValidationError(
        `Описание для ИИ — не длиннее ${MAX_AI_DESCRIPTION_LENGTH} символов`,
      );
      return;
    }

    const next = projects.map((item) => toInput(toForm(item)));
    const input = toInput(form);

    if (editingIndex === null) {
      next.push(input);
    } else {
      next[editingIndex] = input;
    }

    const isCreated = editingIndex === null;
    const saved = await saveList(next, isCreated ? 'Проект добавлен' : 'Проект сохранён');

    if (saved) {
      setIsDialogOpen(false);
    }
  }

  async function handleDelete(index: number) {
    const next = projects
      .filter((_, itemIndex) => itemIndex !== index)
      .map((item) => toInput(toForm(item)));
    const saved = await saveList(next, 'Проект удалён');

    if (saved) {
      setDeletingIndex(null);
    }
  }

  const isLoading =
    projectsStatus === 'loading' || projectsStatus === 'idle' || projectsResumeId !== resumeId;
  const formError = validationError ?? saveProjectsError;

  if (projectsStatus === 'failed') {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-destructive">{projectsError ?? 'Не удалось загрузить проекты'}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void dispatch(fetchResumeProjects(resumeId))}
        >
          Повторить
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Загрузка проектов…</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Проекты</p>
        <Button type="button" size="sm" variant="outline" onClick={openCreate}>
          Добавить проект
        </Button>
      </div>

      {projects.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Проекты не добавлены. Нажмите «Добавить проект», чтобы заполнить список.
        </p>
      ) : (
        <ul className="space-y-3 text-sm">
          {projects.map((item, index) => {
            const details = [item.role, item.stack].filter((value): value is string =>
              Boolean(value),
            );

            return (
              <li key={item.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{item.name}</p>
                    {details.length ? (
                      <p className="text-muted-foreground">{details.join(' · ')}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isSavingProjects}
                      onClick={() => openEdit(index)}
                    >
                      Изменить
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isSavingProjects}
                      onClick={() => {
                        dispatch(clearProjectsError());
                        setDeletingIndex(index);
                      }}
                    >
                      Удалить
                    </Button>
                  </div>
                </div>
                <Markdown className="mt-1">{item.description}</Markdown>
                {item.url ? (
                  <p className="mt-1 break-all">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline underline-offset-2"
                    >
                      {item.url}
                    </a>
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          if (!isSavingProjects) {
            setIsDialogOpen(open);
          }
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingIndex === null ? 'Новый проект' : 'Редактирование проекта'}
            </DialogTitle>
            <DialogDescription>
              Название и описание обязательны, остальные поля можно заполнить позже.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground" htmlFor="project-name">
                  Название <span className="text-destructive">*</span>
                </label>
                <Input
                  id="project-name"
                  value={form.name}
                  placeholder="VacancyFinder"
                  disabled={isSavingProjects}
                  onChange={(event) => updateForm({ name: event.target.value })}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs text-muted-foreground" htmlFor="project-url">
                  Ссылка на проект или репозиторий
                </label>
                <Input
                  id="project-url"
                  value={form.url}
                  placeholder="https://github.com/user/repo"
                  disabled={isSavingProjects}
                  onChange={(event) => updateForm({ url: event.target.value })}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs text-muted-foreground" htmlFor="project-stack">
                  Стек
                </label>
                <Input
                  id="project-stack"
                  value={form.stack}
                  placeholder="React, TypeScript, Node.js"
                  disabled={isSavingProjects}
                  onChange={(event) => updateForm({ stack: event.target.value })}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs text-muted-foreground" htmlFor="project-role">
                  Роль в проекте
                </label>
                <Input
                  id="project-role"
                  value={form.role}
                  placeholder="Full-stack разработчик"
                  disabled={isSavingProjects}
                  onChange={(event) => updateForm({ role: event.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs text-muted-foreground" htmlFor="project-description">
                Описание <span className="text-destructive">*</span>
              </label>
              <textarea
                id="project-description"
                value={form.description}
                placeholder="Что за проект, какую задачу решает, что вы делали"
                rows={3}
                disabled={isSavingProjects}
                className={textareaClassName}
                onChange={(event) => updateForm({ description: event.target.value })}
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs text-muted-foreground" htmlFor="project-ai-description">
                Описание проекта для ИИ
              </label>
              <textarea
                id="project-ai-description"
                value={form.aiDescription}
                placeholder="README.md, описание архитектуры, используемые подходы и инструкции"
                rows={6}
                disabled={isSavingProjects}
                className={textareaClassName}
                onChange={(event) => updateForm({ aiDescription: event.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Используется только для генерации сопроводительных писем под вакансию. Сюда можно
                вставить README, описание архитектуры или другие инструкции. В резюме и на панели
                это поле не выводится.
              </p>
            </div>

            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSavingProjects}
              onClick={() => setIsDialogOpen(false)}
            >
              Отмена
            </Button>
            <Button type="button" disabled={isSavingProjects} onClick={() => void handleSubmit()}>
              {isSavingProjects ? 'Сохранение…' : 'Сохранить'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deletingIndex !== null}
        onOpenChange={(open) => {
          if (!open && !isSavingProjects) {
            setDeletingIndex(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Удалить проект?</DialogTitle>
            <DialogDescription>
              {deletingIndex !== null && projects[deletingIndex]
                ? `Проект «${projects[deletingIndex].name}» будет удалён из резюме без возможности отмены.`
                : 'Проект будет удалён из резюме без возможности отмены.'}
            </DialogDescription>
          </DialogHeader>

          {saveProjectsError ? (
            <p className="text-sm text-destructive">{saveProjectsError}</p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSavingProjects}
              onClick={() => setDeletingIndex(null)}
            >
              Отмена
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isSavingProjects}
              onClick={() => {
                if (deletingIndex !== null) {
                  void handleDelete(deletingIndex);
                }
              }}
            >
              {isSavingProjects ? 'Удаление…' : 'Удалить'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
