// Роуты работы с опытом работы резюме.
import { Router } from 'express';
import {
  addResumeExperience,
  listResumeExperiences,
  removeAllResumeExperiences,
  removeResumeExperience,
  replaceResumeExperiences,
  type AddResumeExperienceInput,
} from '../../db/repositories/resume-experience.repository.js';
import { getResumeById } from '../../db/repositories/resume.repository.js';

export const resumeExperiencesRouter = Router();

const MAX_COMPANY_LENGTH = 200;
const MAX_TITLE_LENGTH = 200;
const MAX_TEXT_LENGTH = 5000;
const MAX_AI_DESCRIPTION_LENGTH = 20000;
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

/** nullable — поле может отсутствовать и быть null. */
type NumberCheck =
  | { ok: true; value: number }
  | { ok: false; error: string };

function readRequiredInt(
  value: unknown,
  error: string,
  min: number,
  max: number,
): NumberCheck {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    return { ok: false, error };
  }

  return { ok: true, value };
}

function readOptionalInt(
  value: unknown,
  error: string,
  min: number,
  max: number,
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (value === undefined || value === null) {
    return { ok: true, value: null };
  }

  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    return { ok: false, error };
  }

  return { ok: true, value };
}

/** undefined — не передано, null — очистить, строка — trim (пустая → null). */
function readOptionalText(
  value: unknown,
  error: string,
  maxLength: number,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null) {
    return { ok: true, value: null };
  }

  if (typeof value !== 'string') {
    return { ok: false, error };
  }

  const trimmed = value.trim();

  if (trimmed.length > maxLength) {
    return { ok: false, error: `${error} — не длиннее ${maxLength} символов` };
  }

  return { ok: true, value: trimmed ? trimmed : null };
}

/** Разбирает запись об опыте работы или возвращает текст ошибки. */
function parseExperienceInput(
  raw: unknown,
): { ok: true; value: AddResumeExperienceInput } | { ok: false; error: string } {
  const body = asBody(raw);

  const position = readRequiredInt(body.position, 'Укажите позицию (целое число ≥ 1)', 1, 100000);

  if (!position.ok) {
    return { ok: false, error: position.error };
  }

  if (typeof body.company !== 'string' || !body.company.trim()) {
    return { ok: false, error: 'Укажите компанию' };
  }

  const company = body.company.trim();

  if (company.length > MAX_COMPANY_LENGTH) {
    return { ok: false, error: `Компания — не длиннее ${MAX_COMPANY_LENGTH} символов` };
  }

  if (typeof body.title !== 'string' || !body.title.trim()) {
    return { ok: false, error: 'Укажите должность или профессию' };
  }

  const title = body.title.trim();

  if (title.length > MAX_TITLE_LENGTH) {
    return { ok: false, error: `Должность — не длиннее ${MAX_TITLE_LENGTH} символов` };
  }

  const startMonth = readRequiredInt(body.startMonth, 'Месяц начала — от 1 до 12', 1, 12);

  if (!startMonth.ok) {
    return { ok: false, error: startMonth.error };
  }

  const startYear = readRequiredInt(
    body.startYear,
    `Год начала — от ${MIN_YEAR} до ${MAX_YEAR}`,
    MIN_YEAR,
    MAX_YEAR,
  );

  if (!startYear.ok) {
    return { ok: false, error: startYear.error };
  }

  const endMonth = readOptionalInt(
    body.endMonth,
    'Месяц окончания — от 1 до 12',
    1,
    12,
  );

  if (!endMonth.ok) {
    return { ok: false, error: endMonth.error };
  }

  const endYear = readOptionalInt(
    body.endYear,
    `Год окончания — от ${MIN_YEAR} до ${MAX_YEAR}`,
    MIN_YEAR,
    MAX_YEAR,
  );

  if (!endYear.ok) {
    return { ok: false, error: endYear.error };
  }

  if (typeof body.responsibilities !== 'string' || !body.responsibilities.trim()) {
    return { ok: false, error: 'Укажите обязанности' };
  }

  const responsibilities = body.responsibilities.trim();

  if (responsibilities.length > MAX_TEXT_LENGTH) {
    return { ok: false, error: `Обязанности — не длиннее ${MAX_TEXT_LENGTH} символов` };
  }

  const achievements = readOptionalText(
    body.achievements,
    'Достижения',
    MAX_TEXT_LENGTH,
  );

  if (!achievements.ok) {
    return { ok: false, error: achievements.error };
  }

  const aiDescription = readOptionalText(
    body.aiDescription,
    'Дополнительная информация для ИИ',
    MAX_AI_DESCRIPTION_LENGTH,
  );

  if (!aiDescription.ok) {
    return { ok: false, error: aiDescription.error };
  }

  const stack = readOptionalText(body.stack, 'Стек', MAX_TEXT_LENGTH);

  if (!stack.ok) {
    return { ok: false, error: stack.error };
  }

  return {
    ok: true,
    value: {
      position: position.value,
      company,
      title,
      startMonth: startMonth.value,
      startYear: startYear.value,
      endMonth: endMonth.value,
      endYear: endYear.value,
      responsibilities,
      achievements: achievements.value,
      aiDescription: aiDescription.value,
      stack: stack.value,
    },
  };
}

resumeExperiencesRouter.get('/resume/:resume_id/experiences', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json(listResumeExperiences(resumeId));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeExperiencesRouter.post('/resume/:resume_id/experiences', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const parsed = parseExperienceInput(req.body);

  if (!parsed.ok) {
    res.status(400).json({ ok: false, error: parsed.error });
    return;
  }

  try {
    res.status(201).json(addResumeExperience(resumeId, parsed.value));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeExperiencesRouter.put('/resume/:resume_id/experiences', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const body = asBody(req.body);

  if (!Array.isArray(body.experiences)) {
    res.status(400).json({ ok: false, error: 'Поле experiences должно быть массивом' });
    return;
  }

  if (body.experiences.length > 100) {
    res.status(400).json({ ok: false, error: 'Не более 100 записей опыта в резюме' });
    return;
  }

  const parsed: AddResumeExperienceInput[] = [];

  for (const raw of body.experiences) {
    const item = parseExperienceInput(raw);

    if (!item.ok) {
      res.status(400).json({ ok: false, error: item.error });
      return;
    }

    parsed.push(item.value);
  }

  try {
    res.json(replaceResumeExperiences(resumeId, parsed));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeExperiencesRouter.delete('/resume/:resume_id/experiences', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json({ ok: true, removed: removeAllResumeExperiences(resumeId) });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeExperiencesRouter.delete('/resume/:resume_id/experiences/:experience_id', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const experienceId = Number(req.params.experience_id);

  if (!Number.isInteger(experienceId) || experienceId <= 0) {
    res.status(404).json({ ok: false, error: 'Запись опыта не найдена' });
    return;
  }

  try {
    if (!removeResumeExperience(resumeId, experienceId)) {
      res.status(404).json({ ok: false, error: 'Запись опыта не найдена' });
      return;
    }

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});
