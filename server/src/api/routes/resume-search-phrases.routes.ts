// Роуты работы с поисковыми фразами резюме.
import { Router } from 'express';
import {
  addResumeSearchPhrase,
  listResumeSearchPhrases,
  removeAllResumeSearchPhrases,
  removeResumeSearchPhrase,
  replaceResumeSearchPhrases,
  type AddResumeSearchPhraseInput,
} from '../../db/repositories/resume-search-phrase.repository.js';
import { getResumeById } from '../../db/repositories/resume.repository.js';

export const resumeSearchPhrasesRouter = Router();

const MAX_PHRASES = 100;
const MAX_PHRASE_LENGTH = 300;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

type Body = Record<string, unknown>;

function asBody(body: unknown): Body {
  return body && typeof body === 'object' ? (body as Body) : {};
}

/** Проверяет `resume_id` из пути и существование резюме. */
function readResumeId(value: string): number | null {
  const id = Number(value);

  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  return getResumeById(id) ? id : null;
}

/** Разбирает `{ phrase }` в валидный вход или возвращает текст ошибки. */
function parsePhraseInput(
  raw: unknown,
): { ok: true; value: AddResumeSearchPhraseInput } | { ok: false; error: string } {
  const body = asBody(raw);

  if (typeof body.phrase !== 'string' || !body.phrase.trim()) {
    return { ok: false, error: 'Укажите поисковую фразу' };
  }

  const phrase = body.phrase.trim();

  if (phrase.length > MAX_PHRASE_LENGTH) {
    return { ok: false, error: `Поисковая фраза не длиннее ${MAX_PHRASE_LENGTH} символов` };
  }

  return { ok: true, value: { phrase } };
}

resumeSearchPhrasesRouter.get('/resume/:resume_id/search-phrases', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json(listResumeSearchPhrases(resumeId));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeSearchPhrasesRouter.post('/resume/:resume_id/search-phrases', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const parsed = parsePhraseInput(req.body);

  if (!parsed.ok) {
    res.status(400).json({ ok: false, error: parsed.error });
    return;
  }

  try {
    res.status(201).json(addResumeSearchPhrase(resumeId, parsed.value));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeSearchPhrasesRouter.put('/resume/:resume_id/search-phrases', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const body = asBody(req.body);

  if (!Array.isArray(body.phrases)) {
    res.status(400).json({ ok: false, error: 'Поле phrases должно быть массивом' });
    return;
  }

  if (body.phrases.length > MAX_PHRASES) {
    res.status(400).json({ ok: false, error: `Не более ${MAX_PHRASES} поисковых фраз в резюме` });
    return;
  }

  const parsed: AddResumeSearchPhraseInput[] = [];
  const seen = new Set<string>();

  for (const raw of body.phrases) {
    const item = parsePhraseInput(raw);

    if (!item.ok) {
      res.status(400).json({ ok: false, error: item.error });
      return;
    }

    const key = item.value.phrase.toLowerCase();

    if (seen.has(key)) {
      res.status(400).json({
        ok: false,
        error: `Поисковая фраза «${item.value.phrase}» указана несколько раз`,
      });
      return;
    }

    seen.add(key);
    parsed.push(item.value);
  }

  try {
    res.json(replaceResumeSearchPhrases(resumeId, parsed));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeSearchPhrasesRouter.delete('/resume/:resume_id/search-phrases/:phrase_id', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const phraseId = Number(req.params.phrase_id);

  if (!Number.isInteger(phraseId) || phraseId <= 0) {
    res.status(404).json({ ok: false, error: 'Поисковая фраза не найдена' });
    return;
  }

  try {
    if (!removeResumeSearchPhrase(resumeId, phraseId)) {
      res.status(404).json({ ok: false, error: 'Поисковая фраза не найдена' });
      return;
    }

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeSearchPhrasesRouter.delete('/resume/:resume_id/search-phrases', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json({ ok: true, removed: removeAllResumeSearchPhrases(resumeId) });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});
