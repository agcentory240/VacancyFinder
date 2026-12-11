import { useCallback, useEffect, useState } from 'react';

import { localStorageService, storageKeys } from '@/shared/lib/local-storage';

export type Theme = 'light' | 'dark';

const DEFAULT_THEME: Theme = 'light';

function readTheme(): Theme {
  return localStorageService.get(storageKeys.theme) === 'dark' ? 'dark' : DEFAULT_THEME;
}

function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

/**
 * Тема оформления панели. По умолчанию — светлая,
 * выбор сохраняется в localStorage и применяется при следующей загрузке.
 */
export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(readTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      localStorageService.set(storageKeys.theme, next);
      applyTheme(next);
      return next;
    });
  }, []);

  return { theme, toggleTheme };
}
