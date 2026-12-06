import type { VacancyListItem, VacancyStatus } from '@shared';
import { VACANCY_STATUSES, VACANCY_SUITABLE_MIN_SCORE } from '@shared';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';
import { formatDateTime } from '@/shared/lib/format-date';

/** Подписи статусов вакансии из общего справочника. */
export const VACANCY_STATUS_LABELS = new Map<string, string>(
  VACANCY_STATUSES.map((status) => [status.code, status.label]),
);

/** Визуальные стили бейджа статуса. */
const STATUS_CLASSES: Record<VacancyStatus, string> = {
  applied: 'bg-emerald-100 text-emerald-700',
  wrong_profile: 'bg-amber-100 text-amber-700',
  ignored: 'bg-muted text-muted-foreground',
  rejected: 'bg-destructive/10 text-destructive',
};

/** Цвет бейджа процента соответствия: зелёный / жёлтый / красный. */
function scoreClass(score: number): string {
  if (score >= 70) {
    return 'bg-emerald-100 text-emerald-700';
  }

  if (score >= VACANCY_SUITABLE_MIN_SCORE) {
    return 'bg-amber-100 text-amber-700';
  }

  return 'bg-destructive/10 text-destructive';
}

interface VacancyCardProps {
  /** Вакансия из списка `GET /vacancies`. */
  vacancy: VacancyListItem;
  /** Действия пользователя под карточкой. */
  actions?: ReactNode;
  /**
   * Показывать заглушки вместо критериев отбора, если ИИ ещё не проверял вакансию.
   * В списках подходящих и откликов критерии выводятся только когда они есть.
   */
  showAiPlaceholders?: boolean;
}

/**
 * Единая карточка вакансии для всех списков.
 * Критерии отбора (ответ ИИ-фильтра и детальный анализ) выводятся всегда, если они есть.
 */
export function VacancyCard({ vacancy, actions, showAiPlaceholders = false }: VacancyCardProps) {
  const hasAiCriteria = vacancy.aiReason !== null || vacancy.aiAnalysis !== null;

  return (
    <article className="space-y-3 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-sm font-medium">{vacancy.name}</p>
          <p className="text-xs text-muted-foreground">
            {vacancy.company ?? 'Компания не указана'} · ID {vacancy.id}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {vacancy.aiScore !== null && (
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                scoreClass(vacancy.aiScore),
              )}
            >
              {vacancy.aiScore}%
            </span>
          )}

          {vacancy.status ? (
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-xs font-medium',
                STATUS_CLASSES[vacancy.status],
              )}
            >
              {VACANCY_STATUS_LABELS.get(vacancy.status) ?? vacancy.status}
            </span>
          ) : (
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
              Не размечено
            </span>
          )}
        </div>
      </div>

      {vacancy.description && (
        <p className="line-clamp-3 whitespace-pre-line text-xs text-muted-foreground">
          {vacancy.description}
        </p>
      )}

      {vacancy.responseText && (
        <div className="space-y-1 rounded-md border bg-muted/40 p-3 text-xs">
          <p className="font-medium">Текст отклика:</p>
          <p className="whitespace-pre-line text-muted-foreground">{vacancy.responseText}</p>
        </div>
      )}

      {(hasAiCriteria || showAiPlaceholders || vacancy.parsedAt) && (
        <div className="space-y-1 text-xs text-muted-foreground">
          {(hasAiCriteria || showAiPlaceholders) && (
            <div className="space-y-1 rounded-md border bg-muted/40 p-3">
              <p className="font-medium">Критерий отбора ИИ:</p>
              <p className="whitespace-pre-line">
                {vacancy.aiReason ?? 'ещё не проверялась'}
              </p>
              <p className="pt-1 font-medium">Детальный анализ соответствия:</p>
              <p className="whitespace-pre-line">
                {vacancy.aiAnalysis ?? 'ещё не выполнялся'}
              </p>
            </div>
          )}
          {vacancy.parsedAt && <p>Спарсена: {formatDateTime(vacancy.parsedAt)}</p>}
        </div>
      )}

      {vacancy.url && (
        <a
          className="inline-block break-all text-sm font-medium text-primary underline-offset-4 hover:underline"
          href={vacancy.url}
          target="_blank"
          rel="noreferrer"
        >
          {vacancy.url}
        </a>
      )}

      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </article>
  );
}
