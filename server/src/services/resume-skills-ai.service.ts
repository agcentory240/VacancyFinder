// Определение навыков резюме через DeepSeek: собирает контекст резюме,
// формирует промпт и возвращает предложенный список навыков (без записи в БД).
import { listResumeCourses } from '../db/repositories/resume-course.repository.js';
import { listResumeEducations } from '../db/repositories/resume-education.repository.js';
import { listResumeExperiences } from '../db/repositories/resume-experience.repository.js';
import { listResumeProjects } from '../db/repositories/resume-project.repository.js';
import { getResumeById } from '../db/repositories/resume.repository.js';
import { listResumeSkills } from '../db/repositories/resume-skill.repository.js';

import { chatJson, type ChatMessage } from './ai.service.js';

/** Максимум навыков в ответе модели. */
const MAX_SUGGESTIONS = 50;

/** Максимальная длина названия навыка (совпадает с ограничением роутов). */
const MAX_NAME_LENGTH = 100;

/** Системный промпт: просим строгий JSON-объект со списком навыков. */
const SYSTEM_PROMPT = `Ты — технический рекрутер и карьерный консультант. По данным резюме кандидата составь список его профессиональных навыков.

Правила:
- Используй только то, что явно подтверждено текстом резюме. Не выдумывай навыки.
- Названия навыков — общепринятые и короткие: технологии, инструменты, методы, доменные знания (например «TypeScript», «PostgreSQL», «Docker», «REST API», «управление командой»).
- Не добавляй целые фразы, описания обязанностей и достижения.
- Один навык — одна строка, без уровня владения и пояснений.
- Не дублируй навыки (без учёта регистра).
- Учитывай все разделы резюме: специализации, «О себе», опыт работы (обязанности, достижения, стек, дополнительные заметки), проекты (описание, стек, роль, дополнительные заметки), образование и курсы.
- Верни от 5 до 40 навыков, только релевантные должности и опыту.

Ответ — строго JSON без markdown:
{"skills": ["навык 1", "навык 2"]}`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Собирает компактный текст резюме со всеми связанными разделами. */
function buildResumeContext(resumeId: number): string | null {
  const resume = getResumeById(resumeId);

  if (!resume) {
    return null;
  }

  const parts: string[] = [
    `Должность: ${resume.position}`,
    `Специализации: ${resume.specializations}`,
  ];

  if (resume.about.trim()) {
    parts.push(`О себе:\n${resume.about.trim()}`);
  }

  const skills = listResumeSkills(resumeId);

  if (skills.length > 0) {
    parts.push(`Уже указанные навыки: ${skills.map((skill) => skill.name).join(', ')}`);
  }

  const experiences = listResumeExperiences(resumeId);

  if (experiences.length > 0) {
    const blocks = experiences.map((experience) => {
      const lines = [`- ${experience.title} — ${experience.company}`, `  Обязанности: ${experience.responsibilities}`];

      if (experience.achievements) {
        lines.push(`  Достижения: ${experience.achievements}`);
      }

      if (experience.stack) {
        lines.push(`  Стек: ${experience.stack}`);
      }

      if (experience.aiDescription) {
        lines.push(`  Дополнительно: ${experience.aiDescription}`);
      }

      return lines.join('\n');
    });

    parts.push(`Опыт работы:\n${blocks.join('\n')}`);
  }

  const projects = listResumeProjects(resumeId);

  if (projects.length > 0) {
    const blocks = projects.map((project) => {
      const lines = [`- ${project.name}`];

      if (project.role) {
        lines.push(`  Роль: ${project.role}`);
      }

      if (project.stack) {
        lines.push(`  Стек: ${project.stack}`);
      }

      lines.push(`  Описание: ${project.description}`);

      if (project.aiDescription) {
        lines.push(`  Дополнительно: ${project.aiDescription}`);
      }

      return lines.join('\n');
    });

    parts.push(`Проекты:\n${blocks.join('\n')}`);
  }

  const educations = listResumeEducations(resumeId);

  if (educations.length > 0) {
    const lines = educations.map((education) => `- ${education.name} — ${education.specialty}`);
    parts.push(`Образование:\n${lines.join('\n')}`);
  }

  const courses = listResumeCourses(resumeId);

  if (courses.length > 0) {
    const lines = courses.map(
      (course) => `- ${course.name}${course.specialty ? ` — ${course.specialty}` : ''}`,
    );
    parts.push(`Курсы:\n${lines.join('\n')}`);
  }

  return parts.join('\n\n');
}

/** Валидирует ответ модели и возвращает очищенный список названий навыков. */
function parseSkillPayload(value: unknown): string[] {
  if (!isRecord(value) || !Array.isArray(value.skills)) {
    throw new Error('Ожидался объект вида { skills: string[] }');
  }

  const result: string[] = [];
  const seen = new Set<string>();

  for (const raw of value.skills) {
    if (typeof raw !== 'string') {
      continue;
    }

    const name = raw.replace(/\s+/g, ' ').trim();

    if (!name || name.length > MAX_NAME_LENGTH) {
      continue;
    }

    const key = name.toLowerCase();

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push(name);

    if (result.length >= MAX_SUGGESTIONS) {
      break;
    }
  }

  if (result.length === 0) {
    throw new Error('Модель не вернула ни одного навыка');
  }

  return result;
}

/** Предложенный ИИ навык. */
export interface ResumeSkillSuggestion {
  name: string;
}

/**
 * Просит DeepSeek определить навыки по данным резюме.
 * Возвращает предложения без сохранения; null — если резюме нет.
 */
export async function suggestResumeSkills(resumeId: number): Promise<ResumeSkillSuggestion[] | null> {
  const context = buildResumeContext(resumeId);

  if (context === null) {
    return null;
  }

  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: `Данные резюме:\n\n${context}` },
  ];

  const { data } = await chatJson(messages, parseSkillPayload, {
    temperature: 0.2,
    maxTokens: 1200,
  });

  return data.map((name) => ({ name }));
}
