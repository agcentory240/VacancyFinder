// Роуты работы с проектами резюме (пет-проекты, рабочие проекты и т. п.).
import { Router } from 'express';
import {
  addResumeProject,
  listResumeProjects,
  removeAllResumeProjects,
  removeResumeProject,
  replaceResumeProjects,
  type AddResumeProjectInput,
} from '../../db/repositories/resume-project.repository.js';
import { getResumeById } from '../../db/repositories/resume.repository.js';

export const resumeProjectsRouter = Router();

const MAX_NAME_LENGTH = 200;
const MAX_URL_LENGTH = 2000;
const MAX_TEXT_LENGTH = 5000;
const MAX_AI_DESCRIPTION_LENGTH = 20000;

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

/** Разбирает запись о проекте или возвращает текст ошибки. */
function parseProjectInput(
  raw: unknown,
): { ok: true; value: AddResumeProjectInput } | { ok: false; error: string } {
  const body = asBody(raw);

  if (typeof body.name !== 'string' || !body.name.trim()) {
    return { ok: false, error: 'Укажите название проекта' };
  }

  const name = body.name.trim();

  if (name.length > MAX_NAME_LENGTH) {
    return { ok: false, error: `Название проекта — не длиннее ${MAX_NAME_LENGTH} символов` };
  }

  if (typeof body.description !== 'string' || !body.description.trim()) {
    return { ok: false, error: 'Укажите описание проекта' };
  }

  const description = body.description.trim();

  if (description.length > MAX_TEXT_LENGTH) {
    return { ok: false, error: `Описание проекта — не длиннее ${MAX_TEXT_LENGTH} символов` };
  }

  const url = readOptionalText(body.url);

  if (!url.ok) {
    return { ok: false, error: 'Поле url должно быть строкой' };
  }

  if (typeof url.value === 'string' && url.value.length > MAX_URL_LENGTH) {
    return { ok: false, error: `Ссылка — не длиннее ${MAX_URL_LENGTH} символов` };
  }

  const stack = readOptionalText(body.stack);

  if (!stack.ok) {
    return { ok: false, error: 'Поле stack должно быть строкой' };
  }

  if (typeof stack.value === 'string' && stack.value.length > MAX_TEXT_LENGTH) {
    return { ok: false, error: `Стек — не длиннее ${MAX_TEXT_LENGTH} символов` };
  }

  const role = readOptionalText(body.role);

  if (!role.ok) {
    return { ok: false, error: 'Поле role должно быть строкой' };
  }

  if (typeof role.value === 'string' && role.value.length > MAX_TEXT_LENGTH) {
    return { ok: false, error: `Роль — не длиннее ${MAX_TEXT_LENGTH} символов` };
  }

  const aiDescription = readOptionalText(body.aiDescription);

  if (!aiDescription.ok) {
    return { ok: false, error: 'Поле aiDescription должно быть строкой' };
  }

  if (
    typeof aiDescription.value === 'string' &&
    aiDescription.value.length > MAX_AI_DESCRIPTION_LENGTH
  ) {
    return {
      ok: false,
      error: `Описание для ИИ — не длиннее ${MAX_AI_DESCRIPTION_LENGTH} символов`,
    };
  }

  return {
    ok: true,
    value: {
      name,
      description,
      url: url.value ?? null,
      stack: stack.value ?? null,
      role: role.value ?? null,
      aiDescription: aiDescription.value ?? null,
    },
  };
}

resumeProjectsRouter.get('/resume/:resume_id/projects', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json(listResumeProjects(resumeId));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeProjectsRouter.post('/resume/:resume_id/projects', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const parsed = parseProjectInput(req.body);

  if (!parsed.ok) {
    res.status(400).json({ ok: false, error: parsed.error });
    return;
  }

  try {
    res.status(201).json(addResumeProject(resumeId, parsed.value));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeProjectsRouter.put('/resume/:resume_id/projects', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const body = asBody(req.body);

  if (!Array.isArray(body.projects)) {
    res.status(400).json({ ok: false, error: 'Поле projects должно быть массивом' });
    return;
  }

  if (body.projects.length > 100) {
    res.status(400).json({ ok: false, error: 'Не более 100 проектов в резюме' });
    return;
  }

  const parsed: AddResumeProjectInput[] = [];

  for (const raw of body.projects) {
    const item = parseProjectInput(raw);

    if (!item.ok) {
      res.status(400).json({ ok: false, error: item.error });
      return;
    }

    parsed.push(item.value);
  }

  try {
    res.json(replaceResumeProjects(resumeId, parsed));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeProjectsRouter.delete('/resume/:resume_id/projects', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json({ ok: true, removed: removeAllResumeProjects(resumeId) });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeProjectsRouter.delete('/resume/:resume_id/projects/:project_id', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const projectId = Number(req.params.project_id);

  if (!Number.isInteger(projectId) || projectId <= 0) {
    res.status(404).json({ ok: false, error: 'Проект не найден' });
    return;
  }

  try {
    if (!removeResumeProject(resumeId, projectId)) {
      res.status(404).json({ ok: false, error: 'Проект не найден' });
      return;
    }

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});
