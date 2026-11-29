// Роуты работы с резюме.
import { Router } from 'express';
import {
  createResume,
  duplicateResume,
  getResumeById,
  listResumes,
  updateResume,
  type ResumePatch,
} from '../../db/repositories/resume.repository.js';
import { writeResumeMarkdownFile } from '../../services/resume-markdown.js';

export const resumesRouter = Router();

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

type Body = Record<string, unknown>;

/** Текстовые поля резюме, которые можно не заполнять. */
const OPTIONAL_TEXT_FIELDS = [
  'middleName',
  'city',
  'contactWhatsapp',
  'contactTelegram',
  'contactEmail',
  'contactPhone',
  'contactMax',
  'hhSearchQuery',
] as const;

/** Максимальная длина поискового URL hh.ru. */
const MAX_HH_SEARCH_QUERY_LENGTH = 4000;

type OptionalTextField = (typeof OPTIONAL_TEXT_FIELDS)[number];

function asBody(body: unknown): Body {
  return body && typeof body === 'object' ? (body as Body) : {};
}

/** Обязательное непустое текстовое значение или null. */
function readRequiredText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();

  return trimmed ? trimmed : null;
}

/** undefined — не передано, null — очистить, строка — trim (пустая → null). */
function readOptionalText(
  value: unknown,
): { ok: true; value: string | null | undefined } | { ok: false } {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }

  if (value === null) {
    return { ok: true, value: null };
  }

  if (typeof value !== 'string') {
    return { ok: false };
  }

  const trimmed = value.trim();

  return { ok: true, value: trimmed ? trimmed : null };
}

/** undefined — не передано, null — очистить, целое 0..120 — число. */
function readAge(value: unknown): { ok: true; value: number | null | undefined } | { ok: false } {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }

  if (value === null) {
    return { ok: true, value: null };
  }

  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 120) {
    return { ok: false };
  }

  return { ok: true, value };
}

resumesRouter.get('/resume', (req, res) => {
  try {
    const raw = req.query.with_archive;
    const withArchive = raw === 'true' || raw === '1';

    res.json(listResumes({ withArchive }));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumesRouter.get('/resume/:resume_id', (req, res) => {
  const id = Number(req.params.resume_id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    const resume = getResumeById(id);

    if (!resume) {
      res.status(404).json({ ok: false, error: 'Резюме не найдено' });
      return;
    }

    res.json(resume);
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumesRouter.get('/resume/:resume_id/markdown', (req, res) => {
  const id = Number(req.params.resume_id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    // Файл перезаписывается при каждом вызове — предыдущая версия не сохраняется.
    const file = writeResumeMarkdownFile(id);

    if (!file) {
      res.status(404).json({ ok: false, error: 'Резюме не найдено' });
      return;
    }

    res.json({ ok: true, path: file.path, markdown: file.markdown });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumesRouter.post('/dublicate-resume/:resume_id', (req, res) => {
  const id = Number(req.params.resume_id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    const copy = duplicateResume(id);

    if (!copy) {
      res.status(404).json({ ok: false, error: 'Резюме не найдено' });
      return;
    }

    res.status(201).json(copy);
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumesRouter.post('/resume', (req, res) => {
  const body = asBody(req.body);

  const name = readRequiredText(body.name);
  const lastName = readRequiredText(body.lastName);
  const firstName = readRequiredText(body.firstName);
  const position = readRequiredText(body.position);
  const specializations = readRequiredText(body.specializations);
  const about = readRequiredText(body.about);

  if (!name) {
    res.status(400).json({ ok: false, error: 'Название резюме обязательно' });
    return;
  }

  if (!lastName) {
    res.status(400).json({ ok: false, error: 'Укажите фамилию' });
    return;
  }

  if (!firstName) {
    res.status(400).json({ ok: false, error: 'Укажите имя' });
    return;
  }

  if (!position) {
    res.status(400).json({ ok: false, error: 'Укажите должность' });
    return;
  }

  if (!specializations) {
    res.status(400).json({ ok: false, error: 'Укажите специализации' });
    return;
  }

  if (!about) {
    res.status(400).json({ ok: false, error: 'Заполните блок «Обо мне»' });
    return;
  }

  const optional: Partial<Record<OptionalTextField, string | null>> = {};

  for (const field of OPTIONAL_TEXT_FIELDS) {
    const parsed = readOptionalText(body[field]);

    if (!parsed.ok) {
      res.status(400).json({ ok: false, error: `Поле ${field} должно быть строкой` });
      return;
    }

    if (parsed.value !== undefined) {
      optional[field] = parsed.value;
    }
  }

  if ((optional.hhSearchQuery?.length ?? 0) > MAX_HH_SEARCH_QUERY_LENGTH) {
    res.status(400).json({
      ok: false,
      error: `Поисковый запрос hh.ru не длиннее ${MAX_HH_SEARCH_QUERY_LENGTH} символов`,
    });
    return;
  }

  const age = readAge(body.age);

  if (!age.ok) {
    res.status(400).json({
      ok: false,
      error: 'Возраст должен быть целым числом от 0 до 120',
    });
    return;
  }

  try {
    const created = createResume({
      name,
      lastName,
      firstName,
      position,
      specializations,
      about,
      ...optional,
      ...(age.value !== undefined ? { age: age.value } : {}),
    });

    res.status(201).json(created);
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumesRouter.patch('/resume/:resume_id', (req, res) => {
  const id = Number(req.params.resume_id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const body = asBody(req.body);
  const patch: ResumePatch = {};

  if (body.name !== undefined) {
    const name = readRequiredText(body.name);

    if (!name) {
      res.status(400).json({ ok: false, error: 'Название резюме обязательно' });
      return;
    }

    patch.name = name;
  }

  if (body.lastName !== undefined) {
    const lastName = readRequiredText(body.lastName);

    if (!lastName) {
      res.status(400).json({ ok: false, error: 'Фамилия не может быть пустой' });
      return;
    }

    patch.lastName = lastName;
  }

  if (body.firstName !== undefined) {
    const firstName = readRequiredText(body.firstName);

    if (!firstName) {
      res.status(400).json({ ok: false, error: 'Имя не может быть пустым' });
      return;
    }

    patch.firstName = firstName;
  }

  for (const [field, message] of [
    ['position', 'Должность не может быть пустой'],
    ['specializations', 'Специализации не могут быть пустыми'],
    ['about', 'Блок «Обо мне» не может быть пустым'],
  ] as const) {
    if (body[field] === undefined) {
      continue;
    }

    const value = readRequiredText(body[field]);

    if (!value) {
      res.status(400).json({ ok: false, error: message });
      return;
    }

    patch[field] = value;
  }

  for (const field of OPTIONAL_TEXT_FIELDS) {
    const parsed = readOptionalText(body[field]);

    if (!parsed.ok) {
      res.status(400).json({ ok: false, error: `Поле ${field} должно быть строкой` });
      return;
    }

    if (parsed.value !== undefined) {
      patch[field] = parsed.value;
    }
  }

  if ((patch.hhSearchQuery?.length ?? 0) > MAX_HH_SEARCH_QUERY_LENGTH) {
    res.status(400).json({
      ok: false,
      error: `Поисковый запрос hh.ru не длиннее ${MAX_HH_SEARCH_QUERY_LENGTH} символов`,
    });
    return;
  }

  if (body.age !== undefined) {
    const age = readAge(body.age);

    if (!age.ok) {
      res.status(400).json({
        ok: false,
        error: 'Возраст должен быть целым числом от 0 до 120',
      });
      return;
    }

    patch.age = age.value;
  }

  if (body.archive !== undefined) {
    if (typeof body.archive !== 'boolean') {
      res.status(400).json({ ok: false, error: 'Поле archive должно быть boolean' });
      return;
    }

    patch.archive = body.archive;
  }

  if (Object.keys(patch).length === 0) {
    res.status(400).json({ ok: false, error: 'Нет данных для обновления' });
    return;
  }

  try {
    const resume = updateResume(id, patch);

    if (!resume) {
      res.status(404).json({ ok: false, error: 'Резюме не найдено' });
      return;
    }

    res.json(resume);
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});
