// Роуты работы с образованием резюме.
import { Router } from 'express';
import {
  addResumeEducation,
  listResumeEducations,
  removeAllResumeEducations,
  removeResumeEducation,
  replaceResumeEducations,
  type AddResumeEducationInput,
  type ResumeEducationLevel,
} from '../../db/repositories/resume-education.repository.js';
import { getResumeById } from '../../db/repositories/resume.repository.js';

export const resumeEducationsRouter = Router();

const MIN_YEAR = 1900;
const MAX_YEAR = 2100;

const LEVELS: readonly ResumeEducationLevel[] = [
  'SECONDARY',
  'SECONDARY_SPECIAL',
  'INCOMPLETE_HIGHER',
  'HIGHER',
  'BACHELOR',
  'MASTER',
];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

type Body = Record<string, unknown>;

function asBody(body: unknown): Body {
  return body && typeof body === 'object' ? (body as Body) : {};
}

function isLevel(value: unknown): value is ResumeEducationLevel {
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

/** Год окончания: undefined — не передано, null — очистить, целое 1900..2100. */
function readGraduationYear(
  value: unknown,
): { ok: true; value: number | null | undefined } | { ok: false } {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }

  if (value === null) {
    return { ok: true, value: null };
  }

  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < MIN_YEAR ||
    value > MAX_YEAR
  ) {
    return { ok: false };
  }

  return { ok: true, value };
}

/** Разбирает запись об образовании или возвращает текст ошибки. */
function parseEducationInput(
  raw: unknown,
): { ok: true; value: AddResumeEducationInput } | { ok: false; error: string } {
  const body = asBody(raw);

  if (typeof body.name !== 'string' || !body.name.trim()) {
    return { ok: false, error: 'Укажите название учебного заведения' };
  }

  if (typeof body.specialty !== 'string' || !body.specialty.trim()) {
    return { ok: false, error: 'Укажите специальность' };
  }

  if (!isLevel(body.level)) {
    return {
      ok: false,
      error:
        'Уровень образования должен быть одним из: SECONDARY, SECONDARY_SPECIAL, ' +
        'INCOMPLETE_HIGHER, HIGHER, BACHELOR, MASTER',
    };
  }

  const year = readGraduationYear(body.graduationYear);

  if (!year.ok) {
    return {
      ok: false,
      error: `Год окончания должен быть целым числом от ${MIN_YEAR} до ${MAX_YEAR}`,
    };
  }

  return {
    ok: true,
    value: {
      name: body.name.trim(),
      specialty: body.specialty.trim(),
      level: body.level,
      graduationYear: year.value ?? null,
    },
  };
}

resumeEducationsRouter.get('/resume/:resume_id/educations', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json(listResumeEducations(resumeId));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeEducationsRouter.post('/resume/:resume_id/educations', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const parsed = parseEducationInput(req.body);

  if (!parsed.ok) {
    res.status(400).json({ ok: false, error: parsed.error });
    return;
  }

  try {
    res.status(201).json(addResumeEducation(resumeId, parsed.value));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeEducationsRouter.put('/resume/:resume_id/educations', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const body = asBody(req.body);

  if (!Array.isArray(body.educations)) {
    res.status(400).json({ ok: false, error: 'Поле educations должно быть массивом' });
    return;
  }

  if (body.educations.length > 100) {
    res.status(400).json({ ok: false, error: 'Не более 100 записей об образовании' });
    return;
  }

  const parsed: AddResumeEducationInput[] = [];

  for (const raw of body.educations) {
    const item = parseEducationInput(raw);

    if (!item.ok) {
      res.status(400).json({ ok: false, error: item.error });
      return;
    }

    parsed.push(item.value);
  }

  try {
    res.json(replaceResumeEducations(resumeId, parsed));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeEducationsRouter.delete('/resume/:resume_id/educations', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json({ ok: true, removed: removeAllResumeEducations(resumeId) });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeEducationsRouter.delete('/resume/:resume_id/educations/:education_id', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const educationId = Number(req.params.education_id);

  if (!Number.isInteger(educationId) || educationId <= 0) {
    res.status(404).json({ ok: false, error: 'Запись об образовании не найдена' });
    return;
  }

  try {
    if (!removeResumeEducation(resumeId, educationId)) {
      res.status(404).json({ ok: false, error: 'Запись об образовании не найдена' });
      return;
    }

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});
