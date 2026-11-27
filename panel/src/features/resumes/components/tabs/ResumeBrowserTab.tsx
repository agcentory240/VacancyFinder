import type { BrowserProfileStatus } from '@shared';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { Button } from '@/shared/ui/button';

import { resumeService } from '../../api/resume.service';

const INSTRUCTION =
  'Откройте браузер и авторизуйтесь на сайтах поиска работ, чтобы автоматический парсинг ' +
  'запускался уже в авторизованном браузере. После того как авторизуетесь на всех нужных ' +
  'сайтах, браузер можно закрыть. Операцию надо провести всего один раз.';

/** Настройки браузера резюме: статус профиля и кнопка его создания. */
export function ResumeBrowserTab() {
  const { id } = useParams<{ id: string }>();
  const resumeId = Number(id);
  const isValidId = Number.isInteger(resumeId) && resumeId > 0;

  const [status, setStatus] = useState<BrowserProfileStatus | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [isCreating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    if (!isValidId) {
      setLoading(false);
      setError('Некорректный ID резюме');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      setStatus(await resumeService.getBrowserProfile(resumeId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось получить статус профиля');
    } finally {
      setLoading(false);
    }
  }, [isValidId, resumeId]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  async function handleCreate() {
    if (!isValidId) {
      return;
    }

    setCreating(true);
    setError(null);

    try {
      await resumeService.createBrowserProfile(resumeId);
      setStatus({ ok: true, created: true, status: 'created' });
      toast.success('Браузер открыт. Авторизуйтесь на нужных сайтах и закройте его.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось создать профиль браузера');
    } finally {
      setCreating(false);
    }
  }

  const isCreated = status?.created === true;

  return (
    <div className="flex flex-col gap-4">
      <div className="space-y-1">
        <p className="text-sm font-medium">Настройки браузера</p>
        <p className="max-w-2xl text-sm text-muted-foreground">{INSTRUCTION}</p>
      </div>

      <div className="flex items-center gap-2 text-sm">
        <span className="font-medium">Статус профиля:</span>
        {isLoading ? (
          <span className="text-muted-foreground">проверка…</span>
        ) : isCreated ? (
          <span className="text-emerald-600">создан</span>
        ) : (
          <span className="text-destructive">не создан</span>
        )}
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" disabled={!isValidId || isCreating} onClick={() => void handleCreate()}>
          {isCreating
            ? 'Открываем браузер…'
            : isCreated
              ? 'Открыть браузер снова'
              : 'Создать профиль браузера'}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={isLoading}
          onClick={() => void loadStatus()}
        >
          Обновить статус
        </Button>
      </div>
    </div>
  );
}
