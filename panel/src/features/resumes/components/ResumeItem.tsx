import type { ResumeListItem } from '@shared';
import { useNavigate } from 'react-router-dom';

import { cn } from '@/lib/utils';
import { Button } from '@/shared/ui/button';

interface ResumeItemProps {
  item: ResumeListItem;
}

export function ResumeItem({ item }: ResumeItemProps) {
  const navigate = useNavigate();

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
    </div>
  );
}
