// Генерация текста отклика на вакансию hh под конкретное резюме.
// Собирает профиль резюме с контактами, отправляет вакансию и профиль в DeepSeek
// и возвращает готовый текст отклика для ручной правки пользователем.
import { listResumeCourses } from '../db/repositories/resume-course.repository.js';
import { listResumeEducations } from '../db/repositories/resume-education.repository.js';
import { listResumeExperiences } from '../db/repositories/resume-experience.repository.js';
import { getResumeById, type ResumeListItem } from '../db/repositories/resume.repository.js';
import { listResumeSkills } from '../db/repositories/resume-skill.repository.js';
import {
  getVacancyResponseContext,
  type VacancyResponseContext,
} from '../db/repositories/vacancy.repository.js';

import { chat, type ChatMessage } from './ai.service.js';

/** Максимум символов полного текста вакансии в промпте. */
const MAX_DESCRIPTION_CHARS = 6000;

/** Максимум символов блока «О себе». */
const MAX_ABOUT_CHARS = 2000;

/** Максимум символов одной записи опыта/проекта. */
const MAX_BLOCK_CHARS = 2000;

/** Максимум символов готового отклика. */
const MAX_RESPONSE_CHARS = 4000;

const SYSTEM_PROMPT = `Ты — карьерный консультант. Составь отклик (сопроводительное письмо) на вакансию hh.ru от лица кандидата так, чтобы он звучал как живой текст реального человека, а не как шаблон и не как пересказ резюме.

Тон и стиль:
- Начни строго с «Здравствуйте!».
- Пиши на русском, от первого лица, уверенно и по-деловому, но живо. Без канцелярита, штампов и клише вроде «рассмотрите мою кандидатуру», «коммуникабельный», «стрессоустойчивый», без «воды».
- Короткие абзацы по 1–3 предложения, всего 3–5 абзацев, не больше ~1800 символов.
- Только факты из резюме кандидата. Не выдумывай опыт, компании, цифры, зарплаты и технологии.

Структура (гибкая, используй уместные элементы):
1. Вступление — либо коротко представься («Меня зовут …»), либо сразу «Откликаюсь на вакансию …», и одной фразой объясни, почему профиль совпадает.
2. Суть — 2–4 самых релевантных факта из опыта работы, привязанных к требованиям вакансии: конкретные технологии, задачи, роли, масштаб («команда из 4 человек», «14 лет на PHP», «300 заказов»). Можно называть компании и должности из опыта работы.
3. Пробелы — если в вакансии есть явные требования, которых нет в резюме, коротко и честно признай это, затем покажи близкий опыт или понимание кандидата и как он быстро закроет пробел. Не оправдывайся и не приукрашивай.
4. Ожидания — только если в резюме указаны формат работы, занятость или зарплата; упомяни их естественно, если это уместно к вакансии.
5. Завершение — живая фраза вроде «Готов обсудить детали», «Буду рад созвониться и обсудить задачи», «Буду рад обсудить текущие проекты и планы».

Разрешённые приёмы:
- Короткие блоки с заголовком-строкой и двоеточием (например «Прямой релевантный опыт:» или «Честно про пробелы:») — только если это улучшает читаемость.
- Переносы строк и перечисления через новую строку.

Запрещено:
- markdown-разметка (заголовки через #, списки через -, **жирный**), эмодзи, тема письма, обращение к рекрутёру по имени, постскриптум.
- Пересказывать всё резюме подряд или перечислять навыки без связи с вакансией.
- Указывать навыки и опыт, которых нет в резюме.
- Упоминать личные проекты и портфолио, называть их и ссылаться на них. Говори только о том, что кандидат делал: задачи, технологии, результат. Названия личных проектов допустимы, только если вакансия прямо требует портфолио или примеры проектов.
======= REPLACE

Подпись (обязательна в конце):
- С новой строки: «С уважением,» и далее ФИО (в той же строке или следующей — как естественнее).
- Ниже, каждый с новой строки, только те контакты, что переданы в блоке «Контакты для подписи» (телефон, Telegram, email). Если контактов нет — оставь только ФИО.
- Используй только переданное ФИО, не подставляй чужое имя.

Пример эталона тона и структуры (НЕ копируй факты, ФИО и контакты — они только для образца):
Здравствуйте!

Меня зовут Иван. Опыт в разработке — 8 лет, из них 5 — на TypeScript. Работал с Angular, Ionic, PostgreSQL, Docker. Руководил командой из 3 человек: код-ревью, декомпозиция, менторинг.

Умею разбираться в существующем коде, проектировать архитектуру и доводить задачи до результата. Работал над мобильными приложениями и интеграциями с внешними API.

Готов обсудить детали.

С уважением, Иван Петров
+7 (900) 000-00-00
@ivan
ivan@example.com`;

/** Обрезает текст до `max` символов с многоточием. */
function truncate(value: string | null | undefined, max: number): string {
  const text = (value ?? '').replace(/\s+/g, ' ').trim();

  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** ФИО кандидата одной строкой. */
function formatFullName(resume: ResumeListItem): string {
  return [resume.lastName, resume.firstName, resume.middleName]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(' ');
}

/** Контакты для подписи: Telegram, телефон, почта — только заполненные. */
function buildContactLines(resume: ResumeListItem): string[] {
  const lines: string[] = [];

  if (resume.contactTelegram && resume.contactTelegram.trim()) {
    lines.push(`Telegram: ${resume.contactTelegram.trim()}`);
  }

  if (resume.contactPhone && resume.contactPhone.trim()) {
    lines.push(`Телефон: ${resume.contactPhone.trim()}`);
  }

  if (resume.contactEmail && resume.contactEmail.trim()) {
    lines.push(`Email: ${resume.contactEmail.trim()}`);
  }

  return lines;
}

/**
 * Собирает профиль резюме для промпта: должность, специализации, «О себе»,
 * навыки, опыт, проекты, образование и курсы. Дополнительные блоки (`aiDescription`)
 * передаются как подтверждённый реальный опыт кандидата.
 */
function buildResumeProfile(resume: ResumeListItem): string {
  const parts: string[] = [
    `Должность: ${resume.position}`,
    `Специализации: ${resume.specializations}`,
  ];

  if (resume.about.trim()) {
    parts.push(`О себе: ${truncate(resume.about, MAX_ABOUT_CHARS)}`);
  }

  const skills = listResumeSkills(resume.id);

  if (skills.length > 0) {
    parts.push(`Навыки: ${skills.map((skill) => skill.name).join(', ')}`);
  }

  const experiences = listResumeExperiences(resume.id);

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

  const educations = listResumeEducations(resume.id);

  if (educations.length > 0) {
    const lines = educations.map((education) => `- ${education.name} — ${education.specialty}`);
    parts.push(`Образование:\n${lines.join('\n')}`);
  }

  const courses = listResumeCourses(resume.id);

  if (courses.length > 0) {
    const lines = courses.map(
      (course) => `- ${course.name}${course.specialty ? ` — ${course.specialty}` : ''}`,
    );
    parts.push(`Курсы:\n${lines.join('\n')}`);
  }

  return parts.join('\n\n');
}

/** Компактное представление вакансии для промпта. */
function buildVacancyBlock(vacancy: VacancyResponseContext): string {
  const text = truncate(vacancy.fullText ?? vacancy.description ?? '', MAX_DESCRIPTION_CHARS);

  return [
    `Название: ${vacancy.name}`,
    `Компания: ${vacancy.company ?? 'не указана'}`,
    `Текст вакансии:\n${text || 'не собран'}`,
  ].join('\n');
}

/** Снимает markdown-обёртку, нормализует переносы и ограничивает длину. */
function normalizeResponse(value: string): string {
  let text = value.replace(/\r\n/g, '\n').trim();

  if (text.startsWith('```')) {
    text = text
      .replace(/^```[a-zA-Z]*\s*/, '')
      .replace(/\s*```$/, '')
      .trim();
  }

  return text.length > MAX_RESPONSE_CHARS ? `${text.slice(0, MAX_RESPONSE_CHARS - 1)}…` : text;
}

/** Результат генерации отклика: готовый текст или причина отказа. */
export type VacancyResponseOutcome =
  | { status: 'ok'; text: string }
  | { status: 'resume_not_found' }
  | { status: 'vacancy_not_found' }
  | { status: 'no_full_text' };

/**
 * Составляет отклик на вакансию под указанное резюме.
 * Требует собранный полный текст вакансии (`vacancy_full_text`).
 */
export async function generateVacancyResponse(params: {
  vacancyId: string;
  resumeId: number;
}): Promise<VacancyResponseOutcome> {
  const resume = getResumeById(params.resumeId);

  if (!resume) {
    return { status: 'resume_not_found' };
  }

  const vacancy = getVacancyResponseContext(params.vacancyId);

  if (!vacancy) {
    return { status: 'vacancy_not_found' };
  }

  if (!vacancy.fullText || !vacancy.fullText.trim()) {
    return { status: 'no_full_text' };
  }

  const contacts = buildContactLines(resume);
  const fullName = formatFullName(resume);

  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: [
        `Профиль кандидата:\n${buildResumeProfile(resume)}`,
        `\n\nВакансия:\n${buildVacancyBlock(vacancy)}`,
        `\n\nФИО для подписи: ${fullName}`,
        `\nКонтакты для подписи: ${contacts.length > 0 ? contacts.join('; ') : 'нет'}`,
      ].join(''),
    },
  ];

  const result = await chat(messages, {
    temperature: 0.6,
    maxTokens: 2000,
    // Рассуждения не нужны: весь бюджет токенов должен уйти на текст отклика.
    thinking: false,
  });

  const text = normalizeResponse(result.content);

  if (!text) {
    throw new Error('Модель вернула пустой текст отклика');
  }

  return { status: 'ok', text };
}
