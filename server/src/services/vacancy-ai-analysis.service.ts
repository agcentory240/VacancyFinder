// Детальный ИИ-анализ вакансий: соответствие навыкам и опыту резюме.
// Берёт вакансии «Не размечено» с полным текстом, отправляет пачками в DeepSeek
// и сохраняет процент соответствия и текст анализа с рекомендациями.
import { listResumeCourses } from '../db/repositories/resume-course.repository.js';
import { listResumeEducations } from '../db/repositories/resume-education.repository.js';
import { listResumeExperiences } from '../db/repositories/resume-experience.repository.js';
import { listResumeProjects } from '../db/repositories/resume-project.repository.js';
import { getResumeById } from '../db/repositories/resume.repository.js';
import { listResumeSkills } from '../db/repositories/resume-skill.repository.js';
import {
  applyVacancyAiAnalysis,
  listVacanciesPendingAiAnalysis,
  type VacancyAiAnalysisCandidate,
  type VacancyAiAnalysisResult,
} from '../db/repositories/vacancy.repository.js';

import { chatJson, type ChatMessage } from './ai.service.js';

/** Сколько вакансий отправлять в одном запросе: полные описания объёмные. */
const BATCH_SIZE = 5;

/** Максимум символов полного описания одной вакансии в промпте. */
const MAX_DESCRIPTION_CHARS = 6000;

/** Максимум символов блока «О себе». */
const MAX_ABOUT_CHARS = 2000;

/** Максимум символов одной записи опыта/проекта. */
const MAX_BLOCK_CHARS = 2000;

/** Максимум символов текста анализа в ответе. */
const MAX_ANALYSIS_CHARS = 4000;

const SYSTEM_PROMPT = `Ты — технический рекрутер и карьерный консультант. На вход приходят профиль кандидата (резюме, включая дополнительные блоки с фактическим опытом) и список вакансий hh.ru с полным описанием. Для каждой вакансии оцени, насколько она соответствует кандидату, и дай рекомендации.

Оценивай по двум осям:
1. Навыки и стек (вес 60): совпадение технологий, инструментов и доменных знаний.
2. Опыт и грейд (вес 40): соответствие требуемого опыта уровню кандидата.

Критически важно:
- Если в вакансии есть категоричное требование навыка или технологии (слова «требуется», «обязательно», «строго», «must have»), которого нет у кандидата ни в резюме, ни в дополнительных блоках, — score = 0, даже если остальное совпадает.
- Не считай категоричным требованием пожелания: «будет плюсом», «желательно», «nice to have».
- Дополнительные блоки резюме (опыт и проекты) — это подтверждённый реальный опыт кандидата. Учитывай их наравне с основным резюме, даже если навыка нет в списке навыков.

Правила:
- score — целое число 0–100: 100 — идеальное соответствие, 0 — полное несоответствие.
- analysis — подробный ответ на русском (3–6 предложений): итог, совпавшие навыки, недостающие навыки, рекомендация откликаться или нет и почему.
- Не выдумывай навыки кандидата и требования вакансии.
- Верни ровно по одной записи на каждую вакансию из входа; id не меняй и не выдумывай новые.

Ответ — строго JSON без markdown:
{"results":[{"id":"139702894","score":0,"analysis":"Есть обязательное требование Golang, которого нет у кандидата. Откликаться не стоит."}]}`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Схлопывает пробелы, сохраняя переносы строк. */
function normalizeAnalysis(value: string): string {
  return value
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Обрезает текст до `max` символов с многоточием. */
function truncate(value: string | null | undefined, max: number): string {
  const text = (value ?? '').replace(/\s+/g, ' ').trim();

  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * Собирает профиль резюме для промпта: должность, специализации, «О себе»,
 * навыки, опыт, проекты, образование и курсы. Дополнительные блоки (`aiDescription`)
 * передаются явно как реальный опыт кандидата.
 */
function buildResumeProfile(resumeId: number): string | null {
  const resume = getResumeById(resumeId);

  if (!resume) {
    return null;
  }

  const parts: string[] = [
    `Должность: ${resume.position}`,
    `Специализации: ${resume.specializations}`,
  ];

  if (resume.about.trim()) {
    parts.push(`О себе: ${truncate(resume.about, MAX_ABOUT_CHARS)}`);
  }

  const skills = listResumeSkills(resumeId);

  if (skills.length > 0) {
    parts.push(`Навыки: ${skills.map((skill) => skill.name).join(', ')}`);
  }

  const experiences = listResumeExperiences(resumeId);

  if (experiences.length > 0) {
    const blocks = experiences.map((experience) => {
      const lines = [
        `- ${experience.title} — ${experience.company}`,
        `  Обязанности: ${truncate(experience.responsibilities, MAX_BLOCK_CHARS)}`,
      ];

      if (experience.achievements) {
        lines.push(`  Достижения: ${truncate(experience.achievements, MAX_BLOCK_CHARS)}`);
      }

      if (experience.stack) {
        lines.push(`  Стек: ${truncate(experience.stack, MAX_BLOCK_CHARS)}`);
      }

      if (experience.aiDescription) {
        lines.push(
          `  Дополнительный опыт (учитывать как реальный): ${truncate(
            experience.aiDescription,
            MAX_BLOCK_CHARS,
          )}`,
        );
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
        lines.push(`  Роль: ${truncate(project.role, MAX_BLOCK_CHARS)}`);
      }

      if (project.stack) {
        lines.push(`  Стек: ${truncate(project.stack, MAX_BLOCK_CHARS)}`);
      }

      lines.push(`  Описание: ${truncate(project.description, MAX_BLOCK_CHARS)}`);

      if (project.aiDescription) {
        lines.push(
          `  Дополнительный опыт (учитывать как реальный): ${truncate(
            project.aiDescription,
            MAX_BLOCK_CHARS,
          )}`,
        );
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

/** Компактное представление вакансии для промпта. */
function toPromptVacancy(candidate: VacancyAiAnalysisCandidate): Record<string, string | null> {
  return {
    id: candidate.id,
    name: candidate.name,
    company: candidate.company,
    full_text: truncate(candidate.fullText, MAX_DESCRIPTION_CHARS),
  };
}

/**
 * Валидирует ответ модели и возвращает результаты анализа.
 * Невалидные записи отбрасываются; если валидных нет — исключение.
 */
export function parseVacancyAnalysisPayload(value: unknown): VacancyAiAnalysisResult[] {
  if (!isRecord(value) || !Array.isArray(value.results)) {
    throw new Error('Ожидался объект вида { results: [...] }');
  }

  const results: VacancyAiAnalysisResult[] = [];
  const seen = new Set<string>();

  for (const raw of value.results) {
    if (!isRecord(raw)) {
      continue;
    }

    const rawId = raw.id;

    if (typeof rawId !== 'string' && typeof rawId !== 'number') {
      continue;
    }

    const id = String(rawId).trim();

    if (id === '' || seen.has(id)) {
      continue;
    }

    if (typeof raw.score !== 'number' || !Number.isFinite(raw.score)) {
      continue;
    }

    const analysis =
      typeof raw.analysis === 'string' ? normalizeAnalysis(raw.analysis) : '';

    if (analysis === '') {
      continue;
    }

    seen.add(id);
    results.push({
      id,
      score: Math.round(Math.min(100, Math.max(0, raw.score))),
      analysis:
        analysis.length > MAX_ANALYSIS_CHARS
          ? `${analysis.slice(0, MAX_ANALYSIS_CHARS - 1)}…`
          : analysis,
    });
  }

  if (results.length === 0) {
    throw new Error('Модель не вернула ни одного корректного результата');
  }

  return results;
}

/** Итог детального анализа. */
export interface VacancyAiAnalysisOutcome {
  /** Сколько вакансий проанализировано. */
  analyzed: number;
  /** Сколько отправлено запросов к модели. */
  batches: number;
  /** Причина пропуска прохода; null — анализ выполнен. */
  skippedReason: string | null;
}

/**
 * Отправляет вакансии «Не размечено» с полным текстом в DeepSeek пачками
 * по 5 штук и сохраняет процент соответствия и текст анализа.
 */
export async function analyzeVacanciesForResume(params: {
  resumeId: number;
  /** Ограничить выборку вакансиями, прошедшими предварительный отбор. */
  vacancyIds?: readonly string[];
  /** Колбэк прогресса: сколько вакансий проанализировано из всего найденного. */
  onProgress?: (processed: number, total: number) => void;
}): Promise<VacancyAiAnalysisOutcome> {
  const profile = buildResumeProfile(params.resumeId);

  if (profile === null) {
    return { analyzed: 0, batches: 0, skippedReason: 'Резюме не найдено' };
  }

  const candidates = listVacanciesPendingAiAnalysis(params.vacancyIds);

  if (candidates.length === 0) {
    return { analyzed: 0, batches: 0, skippedReason: 'Нет вакансий с полным описанием' };
  }

  let analyzed = 0;
  let batches = 0;

  for (let start = 0; start < candidates.length; start += BATCH_SIZE) {
    const batch = candidates.slice(start, start + BATCH_SIZE);
    const batchIds = new Set(batch.map((candidate) => candidate.id));

    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      {
        role: 'user',
        content: [
          `Профиль кандидата:\n${profile}`,
          `\n\nВакансии (JSON):\n${JSON.stringify(batch.map(toPromptVacancy))}`,
        ].join(''),
      },
    ];

    const { data } = await chatJson(messages, parseVacancyAnalysisPayload, {
      temperature: 0,
      maxTokens: 8000,
      // Рассуждения модели съедали весь бюджет и оставляли content пустым.
      thinking: false,
    });

    // Защита от галлюцинаций: применяем только результаты по вакансиям из батча.
    const valid = data.filter((result) => batchIds.has(result.id));

    if (valid.length === 0) {
      throw new Error('Модель не вернула результатов по отправленным вакансиям');
    }

    applyVacancyAiAnalysis(valid);
    analyzed += valid.length;
    batches++;

    params.onProgress?.(analyzed, candidates.length);
  }

  return { analyzed, batches, skippedReason: null };
}
