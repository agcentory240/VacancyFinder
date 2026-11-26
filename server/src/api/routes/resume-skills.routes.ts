// Роуты работы с навыками резюме.
import { Router } from 'express';
import {
  addResumeSkill,
  listResumeSkills,
  removeAllResumeSkills,
  removeResumeSkill,
  replaceResumeSkills,
  type AddResumeSkillInput,
} from '../../db/repositories/resume-skill.repository.js';
import { getResumeById } from '../../db/repositories/resume.repository.js';
import { AiError, type AiErrorCode } from '../../services/ai.service.js';
import { suggestResumeSkills } from '../../services/resume-skills-ai.service.js';

export const resumeSkillsRouter = Router();

const MAX_SKILLS = 200;
const MAX_NAME_LENGTH = 100;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** HTTP-статус для кода ошибки ИИ. */
function aiStatus(code: AiErrorCode): number {
  switch (code) {
    case 'AI_NOT_CONFIGURED':
      return 503;
    case 'AI_INVALID_REQUEST':
      return 400;
    case 'AI_RATE_LIMITED':
      return 429;
    case 'AI_TIMEOUT':
      return 504;
    case 'AI_ABORTED':
      return 499;
    default:
      return 502;
  }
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

/** Разбирает `{ name }` в валидный вход или возвращает текст ошибки. */
function parseSkillInput(
  raw: unknown,
): { ok: true; value: AddResumeSkillInput } | { ok: false; error: string } {
  const body = asBody(raw);

  if (typeof body.name !== 'string' || !body.name.trim()) {
    return { ok: false, error: 'Укажите название навыка' };
  }

  const name = body.name.trim();

  if (name.length > MAX_NAME_LENGTH) {
    return { ok: false, error: `Название навыка не длиннее ${MAX_NAME_LENGTH} символов` };
  }

  return { ok: true, value: { name } };
}

resumeSkillsRouter.get('/resume/:resume_id/skills', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json(listResumeSkills(resumeId));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeSkillsRouter.post('/resume/:resume_id/skills/ai-suggest', async (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    const skills = await suggestResumeSkills(resumeId);

    if (skills === null) {
      res.status(404).json({ ok: false, error: 'Резюме не найдено' });
      return;
    }

    res.json({ ok: true, resumeId, skills });
  } catch (error) {
    if (error instanceof AiError) {
      res.status(aiStatus(error.code)).json({
        ok: false,
        error: error.message,
        code: error.code,
      });
      return;
    }

    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeSkillsRouter.post('/resume/:resume_id/skills', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const parsed = parseSkillInput(req.body);

  if (!parsed.ok) {
    res.status(400).json({ ok: false, error: parsed.error });
    return;
  }

  try {
    res.status(201).json(addResumeSkill(resumeId, parsed.value));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeSkillsRouter.put('/resume/:resume_id/skills', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const body = asBody(req.body);

  if (!Array.isArray(body.skills)) {
    res.status(400).json({ ok: false, error: 'Поле skills должно быть массивом' });
    return;
  }

  if (body.skills.length > MAX_SKILLS) {
    res.status(400).json({ ok: false, error: `Не более ${MAX_SKILLS} навыков в резюме` });
    return;
  }

  const parsed: AddResumeSkillInput[] = [];
  const seen = new Set<string>();

  for (const raw of body.skills) {
    const item = parseSkillInput(raw);

    if (!item.ok) {
      res.status(400).json({ ok: false, error: item.error });
      return;
    }

    const key = item.value.name.toLowerCase();

    if (seen.has(key)) {
      res.status(400).json({
        ok: false,
        error: `Навык «${item.value.name}» указан несколько раз`,
      });
      return;
    }

    seen.add(key);
    parsed.push(item.value);
  }

  try {
    res.json(replaceResumeSkills(resumeId, parsed));
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeSkillsRouter.delete('/resume/:resume_id/skills/:skill_id', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  const skillId = Number(req.params.skill_id);

  if (!Number.isInteger(skillId) || skillId <= 0) {
    res.status(404).json({ ok: false, error: 'Навык не найден' });
    return;
  }

  try {
    if (!removeResumeSkill(resumeId, skillId)) {
      res.status(404).json({ ok: false, error: 'Навык не найден' });
      return;
    }

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});

resumeSkillsRouter.delete('/resume/:resume_id/skills', (req, res) => {
  const resumeId = readResumeId(req.params.resume_id);

  if (resumeId === null) {
    res.status(404).json({ ok: false, error: 'Резюме не найдено' });
    return;
  }

  try {
    res.json({ ok: true, removed: removeAllResumeSkills(resumeId) });
  } catch (error) {
    res.status(500).json({ ok: false, error: errorMessage(error) });
  }
});
