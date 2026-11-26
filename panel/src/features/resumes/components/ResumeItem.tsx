import type { ResumeListItem } from '@shared';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { cn } from '@/lib/utils';
import { Button } from '@/shared/ui/button';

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

  async function handleCopy() {
    try {
      const copy = await dispatch(duplicateResume(item.id)).unwrap();

      toast.success(`Резюме скопировано: ${copy.name}`);
      setIsCopyOpen(false);
    } catch {
      // Текст ошибки уже в state.resumes.duplicateError.
    }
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
        <p className="text-xs text-muted-foreground">ID: {item.id}</p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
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
    </div>
  );
}
