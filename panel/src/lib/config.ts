// Централизованная конфигурация панели.

/**
 * Адрес API-сервера. Переопределяется через `VITE_API_URL`.
 * Секретов здесь быть не должно: значения `VITE_*` попадают в бандл.
 */
const DEFAULT_API_URL = 'http://localhost:4999';

export const API_URL: string = (import.meta.env.VITE_API_URL ?? DEFAULT_API_URL).replace(
  /\/+$/,
  '',
);
