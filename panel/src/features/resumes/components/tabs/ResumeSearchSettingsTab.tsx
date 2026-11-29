import type { ResumeSearchPhrase, ResumeStopWord } from '@shared';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';

import { resumeService } from '../../api/resume.service';

const MAX_QUERY_LENGTH = 4000;
const MAX_PHRASE_LENGTH = 300;
const MAX_WORD_LENGTH = 100;

const QUERY_HINT =
  'Настройте поиск вакансий на hh.ru с нужными фильтрами и вставьте сюда URL из адресной ' +
  'строки браузера. По этому запросу будет выполняться сбор вакансий. Сам поисковый запрос роли не играет - будет подставлен запрос из настроек ниже.';

const PHRASE_HINT =
  'Поисковые фразы для hh.ru. Добавляйте отдельные запросы, по которым ищутся вакансии.';

const STOP_WORD_HINT =
  'Вакансии, в названии которых есть любое из этих слов, будут признаны негодными ' +
  'к рассмотрению.';

function errorText(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

/** Настройки поиска резюме: URL поиска hh.ru, поисковые фразы и стоп-слова. */
export function ResumeSearchSettingsTab() {
  const { id } = useParams<{ id: string }>();
  const resumeId = Number(id);
  const isValidId = Number.isInteger(resumeId) && resumeId > 0;

  const [isLoading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [savedQuery, setSavedQuery] = useState('');
  const [isSavingQuery, setSavingQuery] = useState(false);
  const [queryError, setQueryError] = useState<string | null>(null);

  const [phrases, setPhrases] = useState<ResumeSearchPhrase[]>([]);
  const [phraseInput, setPhraseInput] = useState('');
  const [phrasesError, setPhrasesError] = useState<string | null>(null);
  const [isAddingPhrase, setAddingPhrase] = useState(false);
  const [deletingPhraseId, setDeletingPhraseId] = useState<number | null>(null);

  const [words, setWords] = useState<ResumeStopWord[]>([]);
  const [wordInput, setWordInput] = useState('');
  const [wordsError, setWordsError] = useState<string | null>(null);
  const [isAddingWord, setAddingWord] = useState(false);
  const [deletingWordId, setDeletingWordId] = useState<number | null>(null);

  const loadAll = useCallback(async () => {
    if (!isValidId) {
      setLoading(false);
      setLoadError('Некорректный ID резюме');
      return;
    }

    setLoading(true);
    setLoadError(null);

    try {
      const [resume, phraseList, wordList] = await Promise.all([
        resumeService.getById(resumeId),
        resumeService.getSearchPhrases(resumeId),
        resumeService.getStopWords(resumeId),
      ]);

      const initialQuery = resume.hhSearchQuery ?? '';

      setQuery(initialQuery);
      setSavedQuery(initialQuery);
      setPhrases(phraseList);
      setWords(wordList);
    } catch (cause) {
      setLoadError(errorText(cause, 'Не удалось загрузить настройки поиска'));
    } finally {
      setLoading(false);
    }
  }, [isValidId, resumeId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSaveQuery(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isValidId || isSavingQuery) {
      return;
    }

    const trimmed = query.trim();

    if (trimmed.length > MAX_QUERY_LENGTH) {
      setQueryError(`Ссылка не длиннее ${MAX_QUERY_LENGTH} символов`);
      return;
    }

    setSavingQuery(true);
    setQueryError(null);

    try {
      const updated = await resumeService.update(resumeId, {
        hhSearchQuery: trimmed ? trimmed : null,
      });

      const next = updated.hhSearchQuery ?? '';

      setQuery(next);
      setSavedQuery(next);
      toast.success('Ссылка поиска сохранена');
    } catch (cause) {
      setQueryError(errorText(cause, 'Не удалось сохранить ссылку'));
    } finally {
      setSavingQuery(false);
    }
  }

  async function handleAddPhrase(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isValidId || isAddingPhrase) {
      return;
    }

    const trimmed = phraseInput.trim();

    if (!trimmed) {
      setPhrasesError('Введите поисковую фразу');
      return;
    }

    if (trimmed.length > MAX_PHRASE_LENGTH) {
      setPhrasesError(`Фраза не длиннее ${MAX_PHRASE_LENGTH} символов`);
      return;
    }

    const normalized = trimmed.toLowerCase();

    if (phrases.some((item) => item.phrase.toLowerCase() === normalized)) {
      setPhrasesError(`Фраза «${trimmed}» уже добавлена`);
      return;
    }

    setAddingPhrase(true);
    setPhrasesError(null);

    try {
      const created = await resumeService.addSearchPhrase(resumeId, { phrase: trimmed });

      setPhrases((prev) => (prev.some((item) => item.id === created.id) ? prev : [...prev, created]));
      setPhraseInput('');
      toast.success('Поисковая фраза добавлена');
    } catch (cause) {
      setPhrasesError(errorText(cause, 'Не удалось добавить фразу'));
    } finally {
      setAddingPhrase(false);
    }
  }

  async function handleRemovePhrase(phrase: ResumeSearchPhrase) {
    if (!isValidId) {
      return;
    }

    setDeletingPhraseId(phrase.id);
    setPhrasesError(null);

    try {
      await resumeService.deleteSearchPhrase(resumeId, phrase.id);
      setPhrases((prev) => prev.filter((item) => item.id !== phrase.id));
      toast.success(`Фраза «${phrase.phrase}» удалена`);
    } catch (cause) {
      setPhrasesError(errorText(cause, 'Не удалось удалить фразу'));
    } finally {
      setDeletingPhraseId(null);
    }
  }

  async function handleAddWord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isValidId || isAddingWord) {
      return;
    }

    const trimmed = wordInput.trim();

    if (!trimmed) {
      setWordsError('Введите стоп-слово');
      return;
    }

    if (trimmed.length > MAX_WORD_LENGTH) {
      setWordsError(`Стоп-слово не длиннее ${MAX_WORD_LENGTH} символов`);
      return;
    }

    const normalized = trimmed.toLowerCase();

    if (words.some((item) => item.word.toLowerCase() === normalized)) {
      setWordsError(`Стоп-слово «${trimmed}» уже добавлено`);
      return;
    }

    setAddingWord(true);
    setWordsError(null);

    try {
      const created = await resumeService.addStopWord(resumeId, { word: trimmed });

      setWords((prev) => (prev.some((item) => item.id === created.id) ? prev : [...prev, created]));
      setWordInput('');
      toast.success('Стоп-слово добавлено');
    } catch (cause) {
      setWordsError(errorText(cause, 'Не удалось добавить стоп-слово'));
    } finally {
      setAddingWord(false);
    }
  }

  async function handleRemoveWord(word: ResumeStopWord) {
    if (!isValidId) {
      return;
    }

    setDeletingWordId(word.id);
    setWordsError(null);

    try {
      await resumeService.deleteStopWord(resumeId, word.id);
      setWords((prev) => prev.filter((item) => item.id !== word.id));
      toast.success(`Стоп-слово «${word.word}» удалено`);
    } catch (cause) {
      setWordsError(errorText(cause, 'Не удалось удалить стоп-слово'));
    } finally {
      setDeletingWordId(null);
    }
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Загрузка настроек поиска…</p>;
  }

  if (loadError) {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-destructive">{loadError}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void loadAll()}>
          Повторить
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="space-y-1">
          <p className="text-sm font-medium">Ссылка поиска на hh.ru</p>
          <p className="max-w-2xl text-sm text-muted-foreground">{QUERY_HINT}</p>
        </div>

        <form className="space-y-2" onSubmit={(event) => void handleSaveQuery(event)}>
          <Textarea
            name="hhSearchQuery"
            value={query}
            className="min-h-32 font-mono text-xs"
            placeholder="https://hh.ru/search/vacancy?text=backend&area=1&experience=between3And6"
            disabled={isSavingQuery}
            onChange={(event) => {
              setQuery(event.target.value);
              setQueryError(null);
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={isSavingQuery || query.trim() === savedQuery}
            >
              {isSavingQuery ? 'Сохранение…' : 'Сохранить ссылку'}
            </Button>
            {savedQuery ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isSavingQuery}
                onClick={() => {
                  setQuery('');
                  setQueryError(null);
                }}
              >
                Очистить поле
              </Button>
            ) : null}
          </div>

          {queryError ? <p className="text-sm text-destructive">{queryError}</p> : null}
        </form>
      </section>

      <section className="space-y-3 border-t pt-6">
        <div className="space-y-1">
          <p className="text-sm font-medium">Поисковые фразы</p>
          <p className="max-w-2xl text-sm text-muted-foreground">{PHRASE_HINT}</p>
        </div>

        {phrases.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Фразы не добавлены. Введите фразу и нажмите «Добавить».
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {phrases.map((item) => (
              <li key={item.id}>
                <span className="inline-flex items-center gap-1 rounded-full border bg-muted px-3 py-1 text-sm">
                  {item.phrase}
                  <button
                    type="button"
                    aria-label={`Удалить фразу «${item.phrase}»`}
                    title="Удалить фразу"
                    className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
                    disabled={deletingPhraseId === item.id}
                    onClick={() => void handleRemovePhrase(item)}
                  >
                    {deletingPhraseId === item.id ? '…' : '×'}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}

        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => void handleAddPhrase(event)}
        >
          <Input
            name="searchPhrase"
            value={phraseInput}
            placeholder="Например, backend разработчик"
            className="max-w-xs"
            disabled={isAddingPhrase}
            onChange={(event) => {
              setPhraseInput(event.target.value);
              setPhrasesError(null);
            }}
          />
          <Button type="submit" size="sm" disabled={isAddingPhrase}>
            {isAddingPhrase ? 'Сохранение…' : 'Добавить'}
          </Button>
        </form>

        {phrasesError ? <p className="text-sm text-destructive">{phrasesError}</p> : null}
      </section>

      <section className="space-y-3 border-t pt-6">
        <div className="space-y-1">
          <p className="text-sm font-medium">Стоп-слова</p>
          <p className="max-w-2xl text-sm text-muted-foreground">{STOP_WORD_HINT}</p>
        </div>

        {words.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Стоп-слова не добавлены. Введите слово и нажмите «Добавить».
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {words.map((item) => (
              <li key={item.id}>
                <span className="inline-flex items-center gap-1 rounded-full border bg-muted px-3 py-1 text-sm">
                  {item.word}
                  <button
                    type="button"
                    aria-label={`Удалить стоп-слово «${item.word}»`}
                    title="Удалить стоп-слово"
                    className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
                    disabled={deletingWordId === item.id}
                    onClick={() => void handleRemoveWord(item)}
                  >
                    {deletingWordId === item.id ? '…' : '×'}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}

        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => void handleAddWord(event)}
        >
          <Input
            name="stopWord"
            value={wordInput}
            placeholder="Например, стажёр"
            className="max-w-xs"
            disabled={isAddingWord}
            onChange={(event) => {
              setWordInput(event.target.value);
              setWordsError(null);
            }}
          />
          <Button type="submit" size="sm" disabled={isAddingWord}>
            {isAddingWord ? 'Сохранение…' : 'Добавить'}
          </Button>
        </form>

        {wordsError ? <p className="text-sm text-destructive">{wordsError}</p> : null}
      </section>
    </div>
  );
}
