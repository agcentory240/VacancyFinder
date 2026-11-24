import type { ResumeListItem } from '@shared';

import { cn } from '@/lib/utils';

interface ResumeItemProps {
  item: ResumeListItem;
}

export function ResumeItem({ item }: ResumeItemProps) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="min-w-0 space-y-1">
        <p className="truncate text-sm font-medium">{item.name}</p>
        <p className="text-xs text-muted-foreground">ID: {item.id}</p>
      </div>

      <span
        className={cn(
          'shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium',
          item.archive
            ? 'border-border bg-muted text-muted-foreground'
            : 'border-emerald-200 bg-emerald-50 text-emerald-700',
        )}
      >
        {item.archive ? 'В архиве' : 'Активно'}
      </span>
    </div>
  );
}
