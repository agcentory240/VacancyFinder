import type { ResumeLanguage, ResumeLanguageInput, ResumeLanguageLevel } from '@shared';
import { RESUME_LANGUAGE_LEVELS } from '@shared';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';

import {
  clearLanguagesError,
  fetchResumeLanguages,
  saveResumeLanguages,
} from '../../store/resumeSlice';

/** Строка черновика: ключ нужен только для React, пустой уровень — не выбран. */
interface LanguageDraftRow {
  key: string;
  language: string;
  level: ResumeLanguageLevel | '';
}

function createKey(): string {
  return crypto.randomUUID();
}

function toDraft(items: ResumeLanguage[]): LanguageDraftRow[] {
  return items.map((item) => ({
    key: createKey(),
    language: item.language,
    level: item.level,
  }));
}

function levelMeta(level: ResumeLanguageLevel) {
  return RESUME_LANGUAGE_LEVELS.find((item) => item.code === level) ?? null;
}

export function ResumeLanguagesTab() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const {
    languages,
    languagesResumeId,
    languagesStatus,
    languagesError,
    isSavingLanguages,
    saveLanguagesError,
  } = useAppSelector((state) => state.resumes);

  const resumeId = Number(id);
  const isValidId = Number.isInteger(resumeId) && resumeId > 0;

  const [isEditing, setIsEditing] = useState(false);
  const [draftRows, setDraftRows] = useState<LanguageDraftRow[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isValidId) {
      void dispatch(fetchResumeLanguages(resumeId));
    }
  }, [dispatch, isValidId, resumeId]);

  useEffect(() => {
    if (languagesResumeId === resumeId && !isEditing) {
      setDraftRows(toDraft(languages));
    }
  }, [languages, languagesResumeId, resumeId, isEditing]);

  function startEditing() {
    setDraftRows(toDraft(languages));
    setValidationError(null);
    dispatch(clearLanguagesError());
    setIsEditing(true);
  }

  function cancelEditing() {
    setDraftRows(toDraft(languages));
    setValidationError(null);
    setIsEditing(false);
  }

  function addRow() {
    setDraftRows((prev) => [...prev, { key: createKey(), language: '', level: '' }]);
    setValidationError(null);
  }

  function removeRow(key: string) {
    setDraftRows((prev) => prev.filter((row) => row.key !== key));
    setValidationError(null);
  }

  function updateRow(key: string, patch: Partial<Omit<LanguageDraftRow, 'key'>>) {
    setDraftRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    setValidationError(null);
  }

  /** Проверяет черновик и возвращает входные данные или текст ошибки. */
  function collectInput():
    | { ok: true; items: ResumeLanguageInput[] }
    | { ok: false; error: string } {
    const items: ResumeLanguageInput[] = [];
    const seen = new Set<string>();

    for (const row of draftRows) {
      const language = row.language.trim();

      if (!language) {
        return { ok: false, error: 'Заполните название языка во всех строках' };
      }

      if (!row.level) {
        return { ok: false, error: `Выберите уровень для языка «${language}»` };
      }

      const normalized = language.toLowerCase();

      if (seen.has(normalized)) {
        return { ok: false, error: `Язык «${language}» указан несколько раз` };
      }

      seen.add(normalized);
      items.push({ language, level: row.level });
    }

    return { ok: true, items };
  }

  async function handleSave() {
    if (!isValidId) {
      return;
    }

    const collected = collectInput();

    if (!collected.ok) {
      setValidationError(collected.error);
      return;
    }

    setValidationError(null);

    try {
      await dispatch(
        saveResumeLanguages({ id: resumeId, input: { languages: collected.items } }),
      ).unwrap();
      toast.success('Языки сохранены');
      setIsEditing(false);
    } catch {
      // Текст ошибки уже в state.resumes.saveLanguagesError.
    }
  }

  const isLoading =
    languagesStatus === 'loading' || languagesStatus === 'idle' || languagesResumeId !== resumeId;
  const formError = validationError ?? languagesError ?? saveLanguagesError;

  if (languagesStatus === 'failed') {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-destructive">{languagesError ?? 'Не удалось загрузить языки'}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void dispatch(fetchResumeLanguages(resumeId))}
        >
          Повторить
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Загрузка языков…</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Языки</p>
        {isEditing ? null : (
          <Button type="button" size="sm" variant="outline" onClick={startEditing}>
            Изменить
          </Button>
        )}
      </div>

      {isEditing ? (
        <div className="space-y-3">
          {draftRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Языки не добавлены. Нажмите «Добавить язык», чтобы заполнить список.
            </p>
          ) : (
            <ul className="space-y-3">
              {draftRows.map((row, index) => {
                const meta = row.level ? levelMeta(row.level) : null;

                return (
                  <li key={row.key} className="rounded-lg border p-3">
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                      <div className="space-y-2">
                        <label
                          className="text-xs text-muted-foreground"
                          htmlFor={`language-${row.key}`}
                        >
                          Язык
                        </label>
                        <Input
                          id={`language-${row.key}`}
                          name={`languages[${index}].language`}
                          value={row.language}
                          placeholder="Английский"
                          disabled={isSavingLanguages}
                          onChange={(event) => updateRow(row.key, { language: event.target.value })}
                        />
                      </div>

                      <div className="space-y-2">
                        <label
                          className="text-xs text-muted-foreground"
                          htmlFor={`level-${row.key}`}
                        >
                          Уровень владения
                        </label>
                        <Select
                          value={row.level || undefined}
                          disabled={isSavingLanguages}
                          onValueChange={(value) =>
                            updateRow(row.key, { level: value as ResumeLanguageLevel })
                          }
                        >
                          <SelectTrigger id={`level-${row.key}`}>
                            <SelectValue placeholder="Выберите уровень" />
                          </SelectTrigger>
                          <SelectContent>
                            {RESUME_LANGUAGE_LEVELS.map((level) => (
                              <SelectItem key={level.code} value={level.code}>
                                {level.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {meta ? (
                          <p className="text-xs text-muted-foreground">{meta.description}</p>
                        ) : null}
                      </div>

                      <div className="flex items-start justify-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isSavingLanguages}
                          onClick={() => removeRow(row.key)}
                        >
                          Удалить
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSavingLanguages}
              onClick={addRow}
            >
              Добавить язык
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isSavingLanguages}
              onClick={() => void handleSave()}
            >
              {isSavingLanguages ? 'Сохранение…' : 'Сохранить'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isSavingLanguages}
              onClick={cancelEditing}
            >
              Отмена
            </Button>
          </div>
        </div>
      ) : (
        <>
          {languages.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Языки не добавлены. Нажмите «Изменить», чтобы заполнить список.
            </p>
          ) : (
            <dl className="space-y-3 text-sm">
              {languages.map((item) => {
                const meta = levelMeta(item.level);

                return (
                  <div key={item.id} className="rounded-lg border p-3">
                    <dt className="font-medium">{item.language}</dt>
                    <dd className="text-muted-foreground">
                      {meta ? meta.label : item.level}
                      {meta ? ` — ${meta.description}` : null}
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}

          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}

          <details className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
            <summary className="cursor-pointer font-medium text-foreground">
              Пояснение к уровням владения языком
            </summary>
            <ul className="mt-2 space-y-1">
              {RESUME_LANGUAGE_LEVELS.map((level) => (
                <li key={level.code}>
                  <span className="font-medium text-foreground">{level.label}</span> —{' '}
                  {level.description}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </div>
  );
}
