import type { ResumeExperience, ResumeExperienceInput } from '@shared';
import { useEffect, useMemo, useState } from 'react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';
import { cn } from '@/lib/utils';

import {
  clearExperiencesError,
  fetchResumeExperiences,
  saveResumeExperiences,
} from '../../store/resumeSlice';

const MAX_TEXT_LENGTH = 5000;
const MAX_AI_DESCRIPTION_LENGTH = 20000;
const MIN_YEAR = 1900;
const MAX_YEAR = 2100;
/** Значение селектора «месяц не указан» (Radix не поддерживает пустую строку). */
const NO_MONTH = 'none';

/** Названия месяцев по номеру 1..12. */
const MONTHS = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
] as const;

/** Состояние формы опыта работы в модальном окне. Числовые поля — строками. */
interface ExperienceFormState {
  position: string;
  company: string;
  title: string;
  startMonth: string;
  startYear: string;
  endMonth: string;
  endYear: string;
  responsibilities: string;
  achievements: string;
  aiDescription: string;
  stack: string;
}

const EMPTY_FORM: ExperienceFormState = {
  position: '',
  company: '',
  title: '',
  startMonth: '',
  startYear: '',
  endMonth: '',
  endYear: '',
  responsibilities: '',
  achievements: '',
  aiDescription: '',
  stack: '',
};

/** Обрезает значение и превращает пустую строку в null. */
function optionalText(value: string): string | null {
  const trimmed = value.trim();

  return trimmed ? trimmed : null;
}

/** Разбирает необязательное целое из строки; null — пусто, NaN — некорректно. */
function optionalInt(value: string): number | null {
  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  const parsed = Number(trimmed);

  return Number.isInteger(parsed) ? parsed : Number.NaN;
}

/** Разбирает обязательное целое; null — некорректно. */
function requiredInt(value: string): number | null {
  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  const parsed = Number(trimmed);

  return Number.isInteger(parsed) ? parsed : null;
}

function toForm(item: ResumeExperience): ExperienceFormState {
  return {
    position: String(item.position),
    company: item.company,
    title: item.title,
    startMonth: String(item.startMonth),
    startYear: String(item.startYear),
    endMonth: item.endMonth === null ? '' : String(item.endMonth),
    endYear: item.endYear === null ? '' : String(item.endYear),
    responsibilities: item.responsibilities,
    achievements: item.achievements ?? '',
    aiDescription: item.aiDescription ?? '',
    stack: item.stack ?? '',
  };
}

/** Переводит форму в контракт; предполагает, что валидация уже пройдена. */
function toInput(form: ExperienceFormState): ResumeExperienceInput {
  return {
    position: Number(form.position.trim()),
    company: form.company.trim(),
    title: form.title.trim(),
    startMonth: Number(form.startMonth.trim()),
    startYear: Number(form.startYear.trim()),
    endMonth: optionalInt(form.endMonth),
    endYear: optionalInt(form.endYear),
    responsibilities: form.responsibilities.trim(),
    achievements: optionalText(form.achievements),
    aiDescription: optionalText(form.aiDescription),
    stack: optionalText(form.stack),
  };
}

/** Сортировка по позиции, затем по id (стабильная). */
function sortExperiences(items: ResumeExperience[]): ResumeExperience[] {
  return [...items].sort((a, b) => a.position - b.position || a.id - b.id);
}

/** Форматирует «Месяц ГГГГ». */
function formatPeriod(month: number | null, year: number | null): string {
  const monthLabel = month === null ? '' : (MONTHS[month - 1] ?? '');
  const yearLabel = year === null ? '' : String(year);

  return [monthLabel, yearLabel].filter(Boolean).join(' ');
}

/** Работа продолжается: не указаны ни месяц, ни год окончания. */
function isCurrentJob(item: ResumeExperience): boolean {
  return item.endMonth === null && item.endYear === null;
}

/** Собирает полное Markdown-представление записи опыта для модалки просмотра. */
function buildExperienceMarkdown(item: ResumeExperience): string {
  const period = `${formatPeriod(item.startMonth, item.startYear)} — ${
    isCurrentJob(item) ? 'настоящее время' : formatPeriod(item.endMonth, item.endYear)
  }`;

  const blocks: string[] = [
    `## ${item.position}. ${item.title}`,
    `**Компания:** ${item.company}`,
    `**Период:** ${period}`,
  ];

  if (item.stack) {
    blocks.push(`**Стек:** ${item.stack}`);
  }

  blocks.push('### Обязанности', item.responsibilities);

  if (item.achievements) {
    blocks.push('### Достижения', item.achievements);
  }

  return blocks.join('\n\n');
}

/** Возвращает текст ошибки валидации формы или null. */
function validate(form: ExperienceFormState): string | null {
  const position = requiredInt(form.position);

  if (position === null || position < 1) {
    return 'Позиция — целое число больше нуля';
  }

  if (!form.company.trim()) {
    return 'Укажите компанию';
  }

  if (!form.title.trim()) {
    return 'Укажите должность или профессию';
  }

  const startMonth = requiredInt(form.startMonth);

  if (startMonth === null || startMonth < 1 || startMonth > 12) {
    return 'Месяц начала — от 1 до 12';
  }

  const startYear = requiredInt(form.startYear);

  if (startYear === null || startYear < MIN_YEAR || startYear > MAX_YEAR) {
    return `Год начала — от ${MIN_YEAR} до ${MAX_YEAR}`;
  }

  const endMonth = optionalInt(form.endMonth);

  if (Number.isNaN(endMonth) || (endMonth !== null && (endMonth < 1 || endMonth > 12))) {
    return 'Месяц окончания — от 1 до 12';
  }

  const endYear = optionalInt(form.endYear);

  if (Number.isNaN(endYear) || (endYear !== null && (endYear < MIN_YEAR || endYear > MAX_YEAR))) {
    return `Год окончания — от ${MIN_YEAR} до ${MAX_YEAR}`;
  }

  if (!form.responsibilities.trim()) {
    return 'Укажите обязанности';
  }

  if (form.responsibilities.trim().length > MAX_TEXT_LENGTH) {
    return `Обязанности — не длиннее ${MAX_TEXT_LENGTH} символов`;
  }

  if (form.achievements.trim().length > MAX_TEXT_LENGTH) {
    return `Достижения — не длиннее ${MAX_TEXT_LENGTH} символов`;
  }

  if (form.aiDescription.trim().length > MAX_AI_DESCRIPTION_LENGTH) {
    return `Информация для ИИ — не длиннее ${MAX_AI_DESCRIPTION_LENGTH} символов`;
  }

  if (form.stack.trim().length > MAX_TEXT_LENGTH) {
    return `Стек — не длиннее ${MAX_TEXT_LENGTH} символов`;
  }

  return null;
}

const textareaClassName = cn(
  'flex min-h-20 w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none transition-[color,box-shadow] selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30',
  'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
);

export function ResumeExperienceTab() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const {
    experiences,
    experiencesResumeId,
    experiencesStatus,
    experiencesError,
    isSavingExperiences,
    saveExperiencesError,
  } = useAppSelector((state) => state.resumes);

  const resumeId = Number(id);
  const isValidId = Number.isInteger(resumeId) && resumeId > 0;

  const sortedExperiences = useMemo(() => sortExperiences(experiences), [experiences]);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ExperienceFormState>(EMPTY_FORM);
  const [validationError, setValidationError] = useState<string | null>(null);
  /** ID записи, ожидающей подтверждения удаления; null — диалог закрыт. */
  const [deletingId, setDeletingId] = useState<number | null>(null);
  /** ID записи, открытой для просмотра; null — модалка закрыта. */
  const [viewingId, setViewingId] = useState<number | null>(null);

  const viewingItem =
    viewingId === null
      ? null
      : (sortedExperiences.find((item) => item.id === viewingId) ?? null);

  useEffect(() => {
    if (isValidId) {
      void dispatch(fetchResumeExperiences(resumeId));
    }
  }, [dispatch, isValidId, resumeId]);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setValidationError(null);
    dispatch(clearExperiencesError());
    setIsDialogOpen(true);
  }

  function openEdit(item: ResumeExperience) {
    setEditingId(item.id);
    setForm(toForm(item));
    setValidationError(null);
    dispatch(clearExperiencesError());
    setIsDialogOpen(true);
  }

  function updateForm(patch: Partial<ExperienceFormState>) {
    setForm((prev) => ({ ...prev, ...patch }));
    setValidationError(null);
  }

  /** Отправляет полный список опыта на сервер. Возвращает признак успеха. */
  async function saveList(items: ResumeExperienceInput[], message: string): Promise<boolean> {
    if (!isValidId) {
      return false;
    }

    try {
      await dispatch(saveResumeExperiences({ id: resumeId, input: { experiences: items } })).unwrap();
      toast.success(message);
      return true;
    } catch {
      // Текст ошибки уже в state.resumes.saveExperiencesError.
      return false;
    }
  }

  async function handleSubmit() {
    const error = validate(form);

    if (error) {
      setValidationError(error);
      return;
    }

    const next = sortedExperiences.map((item) => toInput(toForm(item)));
    const input = toInput(form);

    if (editingId === null) {
      next.push(input);
    } else {
      const index = sortedExperiences.findIndex((item) => item.id === editingId);

      if (index >= 0) {
        next[index] = input;
      } else {
        next.push(input);
      }
    }

    const isCreated = editingId === null;
    const saved = await saveList(next, isCreated ? 'Опыт добавлен' : 'Опыт сохранён');

    if (saved) {
      setIsDialogOpen(false);
    }
  }

  async function handleDelete(itemId: number) {
    const next = sortedExperiences
      .filter((item) => item.id !== itemId)
      .map((item) => toInput(toForm(item)));
    const saved = await saveList(next, 'Запись опыта удалена');

    if (saved) {
      setDeletingId(null);
    }
  }

  const isLoading =
    experiencesStatus === 'loading' ||
    experiencesStatus === 'idle' ||
    experiencesResumeId !== resumeId;
  const formError = validationError ?? saveExperiencesError;

  if (experiencesStatus === 'failed') {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-destructive">
          {experiencesError ?? 'Не удалось загрузить опыт работы'}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void dispatch(fetchResumeExperiences(resumeId))}
        >
          Повторить
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Загрузка опыта работы…</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Опыт работы</p>
        <Button type="button" size="sm" variant="outline" onClick={openCreate}>
          Добавить опыт
        </Button>
      </div>

      {sortedExperiences.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Опыт не добавлен. Нажмите «Добавить опыт», чтобы заполнить список.
        </p>
      ) : (
        <ul className="space-y-3 text-sm">
          {sortedExperiences.map((item) => (
            <li key={item.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">
                    {item.position}. {item.title}
                  </p>
                  <p className="text-muted-foreground">{item.company}</p>
                  <p className="text-muted-foreground">
                    {formatPeriod(item.startMonth, item.startYear)} —{' '}
                    {isCurrentJob(item)
                      ? 'настоящее время (работаю здесь)'
                      : formatPeriod(item.endMonth, item.endYear)}
                  </p>
                  {item.stack ? (
                    <p className="text-muted-foreground">{item.stack}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setViewingId(item.id)}
                  >
                    Просмотреть блок
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isSavingExperiences}
                    onClick={() => openEdit(item)}
                  >
                    Изменить
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isSavingExperiences}
                    onClick={() => {
                      dispatch(clearExperiencesError());
                      setDeletingId(item.id);
                    }}
                  >
                    Удалить
                  </Button>
                </div>
              </div>
              <Markdown className="mt-2">{item.responsibilities}</Markdown>
              {item.achievements ? (
                <div className="mt-2">
                  <p className="text-sm font-medium">Достижения</p>
                  <Markdown>{item.achievements}</Markdown>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          if (!isSavingExperiences) {
            setIsDialogOpen(open);
          }
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingId === null ? 'Новый опыт работы' : 'Редактирование опыта работы'}
            </DialogTitle>
            <DialogDescription>
              Позиция, компания, должность, дата начала и обязанности обязательны. Список
              сортируется по позиции.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground" htmlFor="experience-position">
                  Позиция <span className="text-destructive">*</span>
                </label>
                <Input
                  id="experience-position"
                  type="number"
                  min={1}
                  value={form.position}
                  placeholder="1"
                  disabled={isSavingExperiences}
                  onChange={(event) => updateForm({ position: event.target.value })}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs text-muted-foreground" htmlFor="experience-company">
                  Компания <span className="text-destructive">*</span>
                </label>
                <Input
                  id="experience-company"
                  value={form.company}
                  placeholder="ООО Ромашка"
                  disabled={isSavingExperiences}
                  onChange={(event) => updateForm({ company: event.target.value })}
                />
              </div>

              <div className="space-y-2 sm:col-span-2">
                <label className="text-xs text-muted-foreground" htmlFor="experience-title">
                  Должность или профессия <span className="text-destructive">*</span>
                </label>
                <Input
                  id="experience-title"
                  value={form.title}
                  placeholder="Full-stack разработчик"
                  disabled={isSavingExperiences}
                  onChange={(event) => updateForm({ title: event.target.value })}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs text-muted-foreground" htmlFor="experience-start">
                  Начало работы <span className="text-destructive">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    value={form.startMonth || undefined}
                    disabled={isSavingExperiences}
                    onValueChange={(value) => updateForm({ startMonth: value })}
                  >
                    <SelectTrigger id="experience-start">
                      <SelectValue placeholder="Месяц" />
                    </SelectTrigger>
                    <SelectContent>
                      {MONTHS.map((label, index) => (
                        <SelectItem key={label} value={String(index + 1)}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    min={MIN_YEAR}
                    max={MAX_YEAR}
                    value={form.startYear}
                    placeholder="Год"
                    disabled={isSavingExperiences}
                    onChange={(event) => updateForm({ startYear: event.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-muted-foreground" htmlFor="experience-end">
                  Окончание работы
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    value={form.endMonth || NO_MONTH}
                    disabled={isSavingExperiences}
                    onValueChange={(value) =>
                      updateForm({ endMonth: value === NO_MONTH ? '' : value })
                    }
                  >
                    <SelectTrigger id="experience-end">
                      <SelectValue placeholder="Месяц" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_MONTH}>Не указан</SelectItem>
                      {MONTHS.map((label, index) => (
                        <SelectItem key={label} value={String(index + 1)}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    min={MIN_YEAR}
                    max={MAX_YEAR}
                    value={form.endYear}
                    placeholder="Год"
                    disabled={isSavingExperiences}
                    onChange={(event) => updateForm({ endYear: event.target.value })}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Не заполняйте, если работаете здесь до сих пор — в списке будет отмечено
                  «настоящее время».
                </p>
              </div>

              <div className="space-y-2 sm:col-span-2">
                <label className="text-xs text-muted-foreground" htmlFor="experience-stack">
                  Стек
                </label>
                <Input
                  id="experience-stack"
                  value={form.stack}
                  placeholder="React, TypeScript, Node.js"
                  disabled={isSavingExperiences}
                  onChange={(event) => updateForm({ stack: event.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs text-muted-foreground" htmlFor="experience-responsibilities">
                Обязанности <span className="text-destructive">*</span>
              </label>
              <textarea
                id="experience-responsibilities"
                value={form.responsibilities}
                placeholder="Что делали: задачи, зона ответственности, процессы"
                rows={3}
                disabled={isSavingExperiences}
                className={textareaClassName}
                onChange={(event) => updateForm({ responsibilities: event.target.value })}
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs text-muted-foreground" htmlFor="experience-achievements">
                Достижения
              </label>
              <textarea
                id="experience-achievements"
                value={form.achievements}
                placeholder="Измеримые результаты, что улучшили, что внедрили"
                rows={3}
                disabled={isSavingExperiences}
                className={textareaClassName}
                onChange={(event) => updateForm({ achievements: event.target.value })}
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs text-muted-foreground" htmlFor="experience-ai">
                Дополнительная информация для ИИ
              </label>
              <textarea
                id="experience-ai"
                value={form.aiDescription}
                placeholder="Контекст, который поможет ИИ точнее писать сопроводительные письма"
                rows={6}
                disabled={isSavingExperiences}
                className={textareaClassName}
                onChange={(event) => updateForm({ aiDescription: event.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Учитывается только при генерации сопроводительных писем. В резюме и на панели
                это поле не выводится.
              </p>
            </div>

            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSavingExperiences}
              onClick={() => setIsDialogOpen(false)}
            >
              Отмена
            </Button>
            <Button
              type="button"
              disabled={isSavingExperiences}
              onClick={() => void handleSubmit()}
            >
              {isSavingExperiences ? 'Сохранение…' : 'Сохранить'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deletingId !== null}
        onOpenChange={(open) => {
          if (!open && !isSavingExperiences) {
            setDeletingId(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Удалить запись опыта?</DialogTitle>
            <DialogDescription>
              {deletingId !== null
                ? `Запись «${
                    sortedExperiences.find((item) => item.id === deletingId)?.title ?? ''
                  }» будет удалена из резюме без возможности отмены.`
                : 'Запись будет удалена из резюме без возможности отмены.'}
            </DialogDescription>
          </DialogHeader>

          {saveExperiencesError ? (
            <p className="text-sm text-destructive">{saveExperiencesError}</p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSavingExperiences}
              onClick={() => setDeletingId(null)}
            >
              Отмена
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isSavingExperiences}
              onClick={() => {
                if (deletingId !== null) {
                  void handleDelete(deletingId);
                }
              }}
            >
              {isSavingExperiences ? 'Удаление…' : 'Удалить'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={viewingId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setViewingId(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Просмотр блока опыта</DialogTitle>
            <DialogDescription>
              {viewingItem
                ? `${viewingItem.company} · ${viewingItem.title}`
                : 'Блок опыта работы'}
            </DialogDescription>
          </DialogHeader>

          {viewingItem ? <Markdown>{buildExperienceMarkdown(viewingItem)}</Markdown> : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setViewingId(null)}>
              Закрыть
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
