// Форматирование дат для интерфейса панели.

/** Форматирует ISO-8601 UTC дату в локальную дату и время; null — прочерк. */
export function formatDateTime(value: string | null): string {
  if (!value) {
    return '—';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(date);
}
