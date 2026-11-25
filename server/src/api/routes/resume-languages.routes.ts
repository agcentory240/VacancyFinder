// Роуты работы с языками резюме.
import { Router } from 'express';
import {
  addResumeLanguage,
  listResumeLanguages,
  removeAllResumeLanguages,
  removeResumeLanguage,
  replaceResumeLanguages,
  type AddResumeLanguageInput,
  type ResumeLanguageLevel,
} from '../../db/repositories/resume-language.repository.js';
import { getResumeById } from '../../db/repositories/resume.repository.js';

export const resumeLanguagesRouter = Router();

const LEVELS: readonly ResumeLanguageLevel[] = [
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
  'NATIVE',
];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

type Body = Record<string, unknown>;

function asBody(body: unknown): Body {
  return body && typeof body === 'object' ? (body as Body) : {};
}

function isLevel(value: unknown): value is ResumeLanguageLevel {
  return typeof value === 'string' && LEVELS.some((level) => level === value);
}

/** Проверяет `resume_id` из пути и существование резюме. */
function readResumeId(value: string): number | null {
  const id = Number(value);

  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  return getResumeById(id) ? id : null;
}

/** Разбирает `{ language, level }` в валидный вход или возвращает текст ошибки. */
function parseLanguageInput(
  raw: unknown,
): { ok: true; value: AddResumeLanguageInput } | { ok: false; error: string } {
  const body = asBody(raw);

  if (typeof body.language !== 'string' || !body.language.trim()) {
    return { ok: false, error: 'Укажите название языка' };
  }

  if (!isLevel(body.level)) {
    return {
      ok: false,
      error: 'Уровень должен быть одним из: A1, A2, B1, B2, C1, C2, NATIVE (родной язык)',
    };
  }

  return { ok: true, value: { language: body.language.trim(), level: body.level } };
}

resumeLanguagesRouter.get('/resume/:resume_id/languages', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json(listResumeLanguages(resumeId));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeLanguagesRouter.post('/resume/:resume_id/languages', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const parsed = parseLanguageInput(req.body);

  if (!parsed.ok) {
    res.status(400).json({ ok: false, error: parsed.error });
    return;
  }

  try {
    res.status(201).json(addResumeLanguage(resumeId, parsed.value));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeLanguagesRouter.put('/resume/:resume_id/languages', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const body = asBody(req.body);

  if (!Array.isArray(body.languages)) {
    res.status(400).json({ ok: false, error: 'Поле languages должно быть массивом' });
    return;
  }

  if (body.languages.length > 100) {
    res.status(400).json({ ok: false, error: 'Не более 100 языков в резюме' });
    return;
  }

  const parsed: AddResumeLanguageInput[] = [];
  const seen = new Set<string>();

  for (const raw of body.languages) {
    const item = parseLanguageInput(raw);

    if (!item.ok) {
      res.status(400).json({ ok: false, error: item.error });
      return;
    }

    if (seen.has(item.value.language)) {
      res.status(400).json({
        ok: false,
        error: `Язык «${item.value.language}» указан несколько раз`,
      });
      return;
    }

    seen.add(item.value.language);
    parsed.push(item.value);
  }

  try {
    res.json(replaceResumeLanguages(resumeId, parsed));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeLanguagesRouter.delete('/resume/:resume_id/languages', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json({ ok: true, removed: removeAllResumeLanguages(resumeId) });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeLanguagesRouter.delete('/resume/:resume_id/languages/:language_id', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const languageId = Number(req.params.language_id);

  if (!Number.isInteger(languageId) || languageId <= 0) {
    res.status(404).json({ ok: false, error: 'Язык не найден' });
    return;
  }

  try {
    if (!removeResumeLanguage(resumeId, languageId)) {
      res.status(404).json({ ok: false, error: 'Язык не найден' });
      return;
    }

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});
