// Формирование markdown-представления резюме и перезапись файла resume/<id>/my_resume.MD.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { listResumeCourses } from '../db/repositories/resume-course.repository.js';
import { listResumeEducations } from '../db/repositories/resume-education.repository.js';
import { listResumeExperiences } from '../db/repositories/resume-experience.repository.js';
import { listResumeLanguages } from '../db/repositories/resume-language.repository.js';
import { listResumeProjects } from '../db/repositories/resume-project.repository.js';
import { getResumeById, type ResumeListItem } from '../db/repositories/resume.repository.js';
import { listResumeSkills } from '../db/repositories/resume-skill.repository.js';

/** Имя файла резюме в каталоге резюме. */
const FILE_NAME = 'my_resume.MD';

/** Каталог артефактов резюме: `<корень проекта>/resume`. */
const RESUME_DIR = fileURLToPath(new URL('../../../resume', import.meta.url));

/** Подписи уровней владения языком. */
const LANGUAGE_LEVEL_LABELS: Record<string, string> = {
  A1: 'A1 — Начальный',
  A2: 'A2 — Элементарный',
  B1: 'B1 — Средний',
  B2: 'B2 — Выше среднего',
  C1: 'C1 — Продвинутый',
  C2: 'C2 — Свободное владение',
  NATIVE: 'Родной язык',
};

/** Подписи уровней образования. */
const EDUCATION_LEVEL_LABELS: Record<string, string> = {
  SECONDARY: 'Среднее',
  SECONDARY_SPECIAL: 'Среднее специальное',
  INCOMPLETE_HIGHER: 'Неоконченное высшее',
  HIGHER: 'Высшее',
  BACHELOR: 'Бакалавр',
  MASTER: 'Магистр',
};

/** Названия месяцев для вывода периода в формате «Март 2024». */
const MONTH_NAMES = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
] as const;

/** Возвращает «год/года/лет» для возраста. */
function pluralizeYears(age: number): string {
  const mod10 = age % 10;
  const mod100 = age % 100;

  if (mod10 === 1 && mod100 !== 11) {
    return 'год';
  }

  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'года';
  }

  return 'лет';
}

/** «Март 2024». */
function formatMonthYear(month: number, year: number): string {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

/** Период работы в формате «Март 2024 — настоящее время». */
function formatPeriod(experience: {
  startMonth: number;
  startYear: number;
  endMonth: number | null;
  endYear: number | null;
}): string {
  const start = formatMonthYear(experience.startMonth, experience.startYear);
  const end =
    experience.endMonth !== null && experience.endYear !== null
      ? formatMonthYear(experience.endMonth, experience.endYear)
      : 'настоящее время';

  return `${start} — ${end}`;
}

/** Собирает markdown-текст резюме со всеми связанными разделами. */
export function buildResumeMarkdown(resume: ResumeListItem): string {
  const sections: string[] = [];

  const fullName = [resume.lastName, resume.firstName, resume.middleName]
    .filter((part): part is string => Boolean(part))
    .join(' ');

  const headerMeta = [
    resume.city,
    resume.age !== null ? `${resume.age} ${pluralizeYears(resume.age)}` : null,
    resume.archive ? 'в архиве' : null,
  ].filter((part): part is string => Boolean(part));

  const headerLines = [`# ${fullName || resume.name}`];

  if (headerMeta.length > 0) {
    headerLines.push(headerMeta.join(' • '));
  }

  sections.push(headerLines.join('\n\n'));

  const contacts = [
    resume.contactPhone ? `- **Телефон:** ${resume.contactPhone}` : null,
    resume.contactTelegram ? `- **Telegram:** ${resume.contactTelegram}` : null,
    resume.contactWhatsapp ? `- **WhatsApp:** ${resume.contactWhatsapp}` : null,
    resume.contactEmail ? `- **Email:** ${resume.contactEmail}` : null,
    resume.contactMax ? `- **MAX:** ${resume.contactMax}` : null,
  ].filter((line): line is string => Boolean(line));

  if (contacts.length > 0) {
    sections.push(`## Контакты\n\n${contacts.join('\n')}`);
  }

  sections.push(
    [
      `## ${resume.position}`,
      `Специализация: **${resume.specializations}**`,
    ].join('\n\n'),
  );

  const skills = listResumeSkills(resume.id);

  if (skills.length > 0) {
    sections.push(`## Навыки\n\n${skills.map((skill) => `\`${skill.name}\``).join(' ')}`);
  }

  const experiences = listResumeExperiences(resume.id);

  if (experiences.length > 0) {
    const blocks = experiences.map((experience) => {
      const lines = [
        `### ${experience.title} — ${experience.company}`,
        `\n**Период:** ${formatPeriod(experience)}`,
      ];

      if (experience.responsibilities) {
        lines.push(`\n**Обязанности:**\n\n${experience.responsibilities}`);
      }

      if (experience.achievements) {
        lines.push(`\n**Достижения:**\n\n${experience.achievements}`);
      }

      if (experience.stack) {
        lines.push(`\n**Стек:** ${experience.stack}`);
      }

      return lines.join('\n');
    });

    sections.push(`## Опыт работы\n\n${blocks.join('\n\n')}`);
  }

  const educations = listResumeEducations(resume.id);

  if (educations.length > 0) {
    const blocks = educations.map((education) => {
      const lines = [`### ${education.name}`];

      if (education.specialty) {
        lines.push(`- **Специальность:** ${education.specialty}`);
      }

      lines.push(`- **Уровень:** ${EDUCATION_LEVEL_LABELS[education.level] ?? education.level}`);

      if (education.graduationYear !== null) {
        lines.push(`- **Год окончания:** ${education.graduationYear}`);
      }

      return lines.join('\n');
    });

    sections.push(`## Образование\n\n${blocks.join('\n\n')}`);
  }

  const courses = listResumeCourses(resume.id);

  if (courses.length > 0) {
    const blocks = courses.map((course) => {
      const lines = [`### ${course.name}`];

      if (course.organization) {
        lines.push(`- **Организация:** ${course.organization}`);
      }

      if (course.specialty) {
        lines.push(`- **Специальность:** ${course.specialty}`);
      }

      if (course.graduationYear !== null) {
        lines.push(`- **Год окончания:** ${course.graduationYear}`);
      }

      return lines.join('\n');
    });

    sections.push(`## Курсы и повышение квалификации\n\n${blocks.join('\n\n')}`);
  }

  const projects = listResumeProjects(resume.id);

  if (projects.length > 0) {
    const blocks = projects.map((project) => {
      const lines = [`### ${project.name}`];

      if (project.role) {
        lines.push(`- **Роль:** ${project.role}`);
      }

      if (project.stack) {
        lines.push(`- **Стек:** ${project.stack}`);
      }

      if (project.url) {
        lines.push(`- **Ссылка:** ${project.url}`);
      }

      lines.push(`\n${project.description}`);

      return lines.join('\n');
    });

    sections.push(`## Портфолио и проекты\n\n${blocks.join('\n\n')}`);
  }

  const languages = listResumeLanguages(resume.id);

  if (languages.length > 0) {
    const lines = languages.map((language) => {
      const label = LANGUAGE_LEVEL_LABELS[language.level] ?? language.level;
      return `- ${language.language} — ${label}`;
    });

    sections.push(`## Языки\n\n${lines.join('\n')}`);
  }

  sections.push(
    [
      `## Обо мне`,
      resume.about,
    ].join('\n\n'),
  );  

  return `${sections.join('\n\n---\n\n')}\n`;
}

/** Результат формирования файла markdown резюме. */
export interface ResumeMarkdownFile {
  markdown: string;
  /** Путь к файлу относительно корня проекта. */
  path: string;
}

/**
 * Собирает markdown резюме и перезаписывает файл `resume/<id>/my_resume.MD`
 * (существующий файл заменяется целиком). Возвращает null, если резюме нет.
 */
export function writeResumeMarkdownFile(resumeId: number): ResumeMarkdownFile | null {
  const resume = getResumeById(resumeId);

  if (!resume) {
    return null;
  }

  const markdown = buildResumeMarkdown(resume);
  const directory = join(RESUME_DIR, String(resumeId));

  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, FILE_NAME), markdown, 'utf8');

  return { markdown, path: `resume/${resumeId}/${FILE_NAME}` };
}
