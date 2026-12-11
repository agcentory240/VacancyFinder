// Единая точка доступа к localStorage. Все ключи получают префикс VACANCY_FINDER_.

const STORAGE_PREFIX = 'VACANCY_FINDER_';

/** Ключи приложения (без префикса). */
export const storageKeys = {
  resumesShowArchive: 'RESUMES_SHOW_ARCHIVE',
  theme: 'THEME',
} as const;

export type StorageKey = (typeof storageKeys)[keyof typeof storageKeys];

function toFullKey(key: StorageKey): string {
  return `${STORAGE_PREFIX}${key}`;
}

export const localStorageService = {
  get(key: StorageKey): string | null {
    try {
      return window.localStorage.getItem(toFullKey(key));
    } catch {
      // Хранилище недоступно (приватный режим, запрет браузера) — работаем без него.
      return null;
    }
  },

  set(key: StorageKey, value: string): void {
    try {
      window.localStorage.setItem(toFullKey(key), value);
    } catch {
      // Игнорируем ошибки доступа к хранилищу.
    }
  },

  remove(key: StorageKey): void {
    try {
      window.localStorage.removeItem(toFullKey(key));
    } catch {
      // Игнорируем ошибки доступа к хранилищу.
    }
  },

  getBoolean(key: StorageKey, fallback = false): boolean {
    const raw = this.get(key);

    if (raw === 'true') {
      return true;
    }

    if (raw === 'false') {
      return false;
    }

    return fallback;
  },

  setBoolean(key: StorageKey, value: boolean): void {
    this.set(key, value ? 'true' : 'false');
  },
};
