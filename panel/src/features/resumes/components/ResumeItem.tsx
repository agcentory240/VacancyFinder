import type { ResumeListItem } from '@shared';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { cn } from '@/lib/utils';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Markdown } from '@/shared/ui/markdown';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';

import { resumeService } from '../api/resume.service';
import { clearDuplicateError, duplicateResume } from '../store/resumeSlice';

interface ResumeItemProps {
  item: ResumeListItem;
}

export function ResumeItem({ item }: ResumeItemProps) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { isDuplicating, duplicateError } = useAppSelector((state) => state.resumes);

  const [isCopyOpen, setIsCopyOpen] = useState(false);
  const copyDialogRef = useRef<HTMLDialogElement>(null);

  const [isMarkdownLoading, setIsMarkdownLoading] = useState(false);
  const [isMarkdownOpen, setIsMarkdownOpen] = useState(false);
  const [markdown, setMarkdown] = useState<string | null>(null);

  useEffect(() => {
    const dialog = copyDialogRef.current;

    if (!dialog) {
      return;
    }

    if (isCopyOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isCopyOpen && dialog.open) {
      dialog.close();
    }
  }, [isCopyOpen]);

  const fullName = [item.lastName, item.firstName, item.middleName]
    .filter((part): part is string => Boolean(part))
    .join(' ');

  const place = [item.city, item.age !== null ? `${item.age} лет` : null]
    .filter(Boolean)
    .join(', ');

  const contacts = [
    item.contactPhone ? `Тел.: ${item.contactPhone}` : null,
    item.contactTelegram ? `Telegram: ${item.contactTelegram}` : null,
    item.contactWhatsapp ? `WhatsApp: ${item.contactWhatsapp}` : null,
    item.contactEmail ? `Почта: ${item.contactEmail}` : null,
    item.contactMax ? `MAX: ${item.contactMax}` : null,
  ].filter(Boolean);

  const searchPhrases = item.searchPhrases ?? [];

  async function handleCopy() {
    try {
      const copy = await dispatch(duplicateResume(item.id)).unwrap();

      toast.success(`Резюме скопировано: ${copy.name}`);
      setIsCopyOpen(false);
    } catch {
      // Текст ошибки уже в state.resumes.duplicateError.
    }
  }

  /** Запрашивает у сервера генерацию файла resume/<id>/my_resume.MD. */
  async function requestMarkdown(): Promise<string | null> {
    setIsMarkdownLoading(true);

    try {
      const result = await resumeService.getMarkdown(item.id);

      setMarkdown(result.markdown);

      return result.markdown;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Не удалось сформировать markdown резюме',
      );

      return null;
    } finally {
      setIsMarkdownLoading(false);
    }
  }

  async function handleViewMarkdown() {
    if (await requestMarkdown()) {
      setIsMarkdownOpen(true);
    }
  }

  function downloadMarkdown(value: string) {
    const blob = new Blob([value], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = 'my_resume.MD';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function handleDownloadMarkdown() {
    const value = await requestMarkdown();

    if (!value) {
      return;
    }

    downloadMarkdown(value);
    toast.success(`Файл resume/${item.id}/my_resume.MD сформирован и скачан`);
  }

  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="min-w-0 space-y-1">
        <p className="truncate text-sm font-medium">{item.name}</p>
        {fullName ? <p className="truncate text-sm">{fullName}</p> : null}
        {place ? <p className="text-xs text-muted-foreground">{place}</p> : null}
        {contacts.length > 0 ? (
          <p className="text-xs text-muted-foreground">{contacts.join(' · ')}</p>
        ) : null}
        {searchPhrases.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {searchPhrases.map((phrase) => (
              <span
                key={phrase}
                className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700"
              >
                {phrase}
              </span>
            ))}
          </div>
        ) : (
          <p className="pt-1 text-xs font-medium text-destructive">Поиск не настроен</p>
        )}
        <p className="text-xs text-muted-foreground">ID: {item.id}</p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => navigate(`/resume/${item.id}`)}
        >
          Редактировать
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isDuplicating}
          onClick={() => {
            dispatch(clearDuplicateError());
            setIsCopyOpen(true);
          }}
        >
          Копировать
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isMarkdownLoading}
          onClick={() => void handleViewMarkdown()}
        >
          Смотреть MD
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isMarkdownLoading}
          onClick={() => void handleDownloadMarkdown()}
        >
          {isMarkdownLoading ? 'Формирование…' : 'Скачать MD'}
        </Button>

        <span
          className={cn(
            'rounded-full border px-2 py-0.5 text-xs font-medium',
            item.archive
              ? 'border-border bg-muted text-muted-foreground'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700',
          )}
        >
          {item.archive ? 'В архиве' : 'Активно'}
        </span>
      </div>

      <dialog
        ref={copyDialogRef}
        aria-labelledby={`resume-copy-title-${item.id}`}
        className="m-auto w-full max-w-md rounded-xl border bg-card p-4 text-card-foreground shadow-lg backdrop:bg-black/50"
        onCancel={() => setIsCopyOpen(false)}
        onClose={() => setIsCopyOpen(false)}
      >
        <div className="space-y-3">
          <h2 id={`resume-copy-title-${item.id}`} className="text-base font-semibold">
            Скопировать резюме?
          </h2>
          <p className="text-sm text-muted-foreground">
            Будет создана полная копия резюме «{item.name}», включая все связанные разделы. К названию
            добавится «(Копия от дата время)».
          </p>
          {duplicateError ? <p className="text-sm text-destructive">{duplicateError}</p> : null}
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isDuplicating}
              onClick={() => setIsCopyOpen(false)}
            >
              Отмена
            </Button>
            <Button type="button" size="sm" disabled={isDuplicating} onClick={() => void handleCopy()}>
              {isDuplicating ? 'Копирование…' : 'Подтвердить'}
            </Button>
          </div>
        </div>
      </dialog>

      <Dialog open={isMarkdownOpen} onOpenChange={setIsMarkdownOpen}>
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Резюме «{item.name}» в формате Markdown</DialogTitle>
            <DialogDescription>
              Файл перезаписывается при каждом нажатии: resume/{item.id}/my_resume.MD
            </DialogDescription>
          </DialogHeader>

          {markdown ? (
            <Tabs defaultValue="preview">
              <TabsList className="w-fit">
                <TabsTrigger value="preview">Превью</TabsTrigger>
                <TabsTrigger value="code">Код MD</TabsTrigger>
              </TabsList>
              <TabsContent
                value="preview"
                className="max-h-[60vh] overflow-auto rounded-md border p-4"
              >
                <Markdown>{markdown}</Markdown>
              </TabsContent>
              <TabsContent
                value="code"
                className="max-h-[60vh] overflow-auto rounded-md border bg-muted/40 p-4"
              >
                <pre className="font-mono text-xs break-words whitespace-pre-wrap">{markdown}</pre>
              </TabsContent>
            </Tabs>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={!markdown}
              onClick={() => {
                if (markdown) {
                  downloadMarkdown(markdown);
                }
              }}
            >
              Скачать MD
            </Button>
            <Button type="button" onClick={() => setIsMarkdownOpen(false)}>
              Закрыть
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
