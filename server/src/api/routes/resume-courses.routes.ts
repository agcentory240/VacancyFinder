// Роуты работы с курсами и повышением квалификации.
import { Router } from 'express';
import {
  addResumeCourse,
  listResumeCourses,
  removeAllResumeCourses,
  removeResumeCourse,
  replaceResumeCourses,
  type AddResumeCourseInput,
} from '../../db/repositories/resume-course.repository.js';
import { getResumeById } from '../../db/repositories/resume.repository.js';

export const resumeCoursesRouter = Router();

const MIN_YEAR = 1900;
const MAX_YEAR = 2100;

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

/** Разбирает запись о курсе или возвращает текст ошибки. */
function parseCourseInput(
  raw: unknown,
): { ok: true; value: AddResumeCourseInput } | { ok: false; error: string } {
  const body = asBody(raw);

  if (typeof body.name !== 'string' || !body.name.trim()) {
    return { ok: false, error: 'Укажите название курса' };
  }

  const organization = readOptionalText(body.organization);

  if (!organization.ok) {
    return { ok: false, error: 'Поле organization должно быть строкой' };
  }

  const specialty = readOptionalText(body.specialty);

  if (!specialty.ok) {
    return { ok: false, error: 'Поле specialty должно быть строкой' };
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
      organization: organization.value ?? null,
      specialty: specialty.value ?? null,
      graduationYear: year.value ?? null,
    },
  };
}

resumeCoursesRouter.get('/resume/:resume_id/courses', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json(listResumeCourses(resumeId));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeCoursesRouter.post('/resume/:resume_id/courses', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const parsed = parseCourseInput(req.body);

  if (!parsed.ok) {
    res.status(400).json({ ok: false, error: parsed.error });
    return;
  }

  try {
    res.status(201).json(addResumeCourse(resumeId, parsed.value));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeCoursesRouter.put('/resume/:resume_id/courses', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const body = asBody(req.body);

  if (!Array.isArray(body.courses)) {
    res.status(400).json({ ok: false, error: 'Поле courses должно быть массивом' });
    return;
  }

  if (body.courses.length > 100) {
    res.status(400).json({ ok: false, error: 'Не более 100 курсов в резюме' });
    return;
  }

  const parsed: AddResumeCourseInput[] = [];

  for (const raw of body.courses) {
    const item = parseCourseInput(raw);

    if (!item.ok) {
      res.status(400).json({ ok: false, error: item.error });
      return;
    }

    parsed.push(item.value);
  }

  try {
    res.json(replaceResumeCourses(resumeId, parsed));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeCoursesRouter.delete('/resume/:resume_id/courses', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json({ ok: true, removed: removeAllResumeCourses(resumeId) });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeCoursesRouter.delete('/resume/:resume_id/courses/:course_id', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const courseId = Number(req.params.course_id);

  if (!Number.isInteger(courseId) || courseId <= 0) {
    res.status(404).json({ ok: false, error: 'Курс не найден' });
    return;
  }

  try {
    if (!removeResumeCourse(resumeId, courseId)) {
      res.status(404).json({ ok: false, error: 'Курс не найден' });
      return;
    }

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});
