// Роуты работы со стоп-словами резюме.
import { Router } from 'express';
import {
  addResumeStopWord,
  listResumeStopWords,
  removeAllResumeStopWords,
  removeResumeStopWord,
  replaceResumeStopWords,
  type AddResumeStopWordInput,
} from '../../db/repositories/resume-stop-word.repository.js';
import { getResumeById } from '../../db/repositories/resume.repository.js';

export const resumeStopWordsRouter = Router();

const MAX_WORDS = 200;
const MAX_WORD_LENGTH = 100;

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

/** Разбирает `{ word }` в валидный вход или возвращает текст ошибки. */
function parseWordInput(
  raw: unknown,
): { ok: true; value: AddResumeStopWordInput } | { ok: false; error: string } {
  const body = asBody(raw);

  if (typeof body.word !== 'string' || !body.word.trim()) {
    return { ok: false, error: 'Укажите стоп-слово' };
  }

  const word = body.word.trim();

  if (word.length > MAX_WORD_LENGTH) {
    return { ok: false, error: `Стоп-слово не длиннее ${MAX_WORD_LENGTH} символов` };
  }

  return { ok: true, value: { word } };
}

resumeStopWordsRouter.get('/resume/:resume_id/stop-words', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json(listResumeStopWords(resumeId));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeStopWordsRouter.post('/resume/:resume_id/stop-words', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const parsed = parseWordInput(req.body);

  if (!parsed.ok) {
    res.status(400).json({ ok: false, error: parsed.error });
    return;
  }

  try {
    res.status(201).json(addResumeStopWord(resumeId, parsed.value));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeStopWordsRouter.put('/resume/:resume_id/stop-words', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const body = asBody(req.body);

  if (!Array.isArray(body.words)) {
    res.status(400).json({ ok: false, error: 'Поле words должно быть массивом' });
    return;
  }

  if (body.words.length > MAX_WORDS) {
    res.status(400).json({ ok: false, error: `Не более ${MAX_WORDS} стоп-слов в резюме` });
    return;
  }

  const parsed: AddResumeStopWordInput[] = [];
  const seen = new Set<string>();

  for (const raw of body.words) {
    const item = parseWordInput(raw);

    if (!item.ok) {
      res.status(400).json({ ok: false, error: item.error });
      return;
    }

    const key = item.value.word.toLowerCase();

    if (seen.has(key)) {
      res.status(400).json({
        ok: false,
        error: `Стоп-слово «${item.value.word}» указано несколько раз`,
      });
      return;
    }

    seen.add(key);
    parsed.push(item.value);
  }

  try {
    res.json(replaceResumeStopWords(resumeId, parsed));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeStopWordsRouter.delete('/resume/:resume_id/stop-words/:word_id', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const wordId = Number(req.params.word_id);

  if (!Number.isInteger(wordId) || wordId <= 0) {
    res.status(404).json({ ok: false, error: 'Стоп-слово не найдено' });
    return;
  }

  try {
    if (!removeResumeStopWord(resumeId, wordId)) {
      res.status(404).json({ ok: false, error: 'Стоп-слово не найдено' });
      return;
    }

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeStopWordsRouter.delete('/resume/:resume_id/stop-words', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json({ ok: true, removed: removeAllResumeStopWords(resumeId) });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});
