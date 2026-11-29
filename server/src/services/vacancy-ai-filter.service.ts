// ИИ-фильтрация собранных вакансий по стоп-словам резюме.
// Берёт вакансии из таблицы vacancies (ai_filtered = 0), которые были найдены для
// конкретного резюме (id из JSON-артефактов), и пачками просит модель отделить
// вакансии чужого направления. Результат пишется в vacancies.ai_filtered/ai_reason_first.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { getResumeArtifactsDir } from '../../parsers/hh/login-hh.js';
import { getResumeById } from '../db/repositories/resume.repository.js';
import { listResumeStopWords } from '../db/repositories/resume-stop-word.repository.js';
import {
  applyVacancyAiVerdicts,
  listVacanciesPendingAiFilter,
  type VacancyAiCandidate,
  type VacancyAiVerdict,
} from '../db/repositories/vacancy.repository.js';

import { chatJson, type ChatMessage } from './ai.service.js';

/** Сколько вакансий отправлять в одном запросе к модели. */
const BATCH_SIZE = 50;

/** Максимум символов описания вакансии в промпте — экономия токенов. */
const MAX_DESCRIPTION_CHARS = 1200;

/** Максимум символов блока «О себе» резюме в промпте. */
const MAX_ABOUT_CHARS = 1500;

/** Максимум символов причины вердикта. */
const MAX_REASON_CHARS = 200;

const SYSTEM_PROMPT = `Ты — технический рекрутер. На вход приходят профиль кандидата (резюме), его стоп-слова и список вакансий hh.ru. Для каждой вакансии реши, соответствует ли она профессиональному направлению кандидата.

Правила:
- Отклоняй (rejected = true) вакансию, если она относится к другому профессиональному направлению или требует технологий/навыков из стоп-слов кандидата. Пример: кандидат — PHP-разработчик, а вакансия — разработчик на Golang.
- Не отклоняй вакансию только из-за нехватки части навыков или неполного совпадения названия, если направление то же.
- reason — очень краткая причина решения на русском, до 15 слов, без воды и без повторения названия вакансии.
- Верни ровно по одной записи на каждую вакансию из входа; id не меняй и не выдумывай новые.

Ответ — строго JSON без markdown:
{"results":[{"id":"123","rejected":true,"reason":"Требуется Golang, кандидат — PHP-разработчик"}]}`;

/** Результат прохода ИИ-фильтрации. */
export interface VacancyAiFilterResult {
  /** Сколько вакансий проверено моделью. */
  checked: number;
  /** Сколько отклонено. */
  rejected: number;
  /** Сколько отправлено запросов к модели. */
  batches: number;
  /** Причина пропуска прохода; null — фильтрация выполнена. */
  skippedReason: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function truncate(value: string, max: number): string {
  const text = normalizeText(value);

  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * Валидирует ответ модели и возвращает вердикты.
 * Невалидные записи отбрасываются; если валидных нет — исключение (ответ не пригоден).
 */
export function parseVacancyFilterPayload(value: unknown): VacancyAiVerdict[] {
  if (!isRecord(value) || !Array.isArray(value.results)) {
    throw new Error('Ожидался объект вида { results: [...] }');
  }

  const verdicts: VacancyAiVerdict[] = [];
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

    if (typeof raw.rejected !== 'boolean') {
      continue;
    }

    const reason = typeof raw.reason === 'string' ? normalizeText(raw.reason) : '';
    const fallback = raw.rejected ? 'Не соответствует профилю резюме' : 'Соответствует профилю';

    seen.add(id);
    verdicts.push({
      id,
      rejected: raw.rejected,
      reason: truncate(reason || fallback, MAX_REASON_CHARS),
    });
  }

  if (verdicts.length === 0) {
    throw new Error('Модель не вернула ни одного корректного вердикта');
  }

  return verdicts;
}

/** Рекурсивно собирает id вакансий из JSON-артефактов в каталоге. */
function collectVacancyIds(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }

  const ids: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      ids.push(...collectVacancyIds(fullPath));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith('.json')) {
      ids.push(path.basename(entry.name, '.json'));
    }
  }

  return ids;
}

/** id вакансий, найденных для резюме (связь через JSON-артефакты). */
function listArtifactVacancyIds(resumeId: number): string[] {
  return collectVacancyIds(path.join(getResumeArtifactsDir(resumeId), 'vacancies'));
}

/** Профиль кандидата для промпта: должность, специализации и «О себе». */
function buildResumeProfile(resumeId: number): string | null {
  const resume = getResumeById(resumeId);

  if (!resume) {
    return null;
  }

  const parts = [
    `Должность: ${resume.position}`,
    `Специализации: ${resume.specializations}`,
  ];

  if (resume.about.trim()) {
    parts.push(`О себе: ${truncate(resume.about, MAX_ABOUT_CHARS)}`);
  }

  return parts.join('\n');
}

/** Компактное представление вакансии для промпта. */
function toPromptVacancy(candidate: VacancyAiCandidate): Record<string, string | null> {
  const text = candidate.fullText?.trim() || candidate.description?.trim() || '';

  return {
    id: candidate.id,
    name: candidate.name,
    company: candidate.company,
    description: text ? truncate(text, MAX_DESCRIPTION_CHARS) : null,
  };
}

/**
 * Прогоняет нефильтрованные вакансии резюме через модель батчами.
 * Ошибка запроса прерывает проход: уже сохранённые вердикты остаются в БД,
 * повторный запуск продолжит с непроверенных.
 */
export async function filterVacanciesByStopWords(params: {
  resumeId: number;
  /** Колбэк прогресса: сколько вакансий проверено из всего найденного. */
  onProgress?: (processed: number, total: number) => void;
}): Promise<VacancyAiFilterResult> {
  const { resumeId, onProgress } = params;
  const stopWords = listResumeStopWords(resumeId).map((item) => item.word);

  if (stopWords.length === 0) {
    return { checked: 0, rejected: 0, batches: 0, skippedReason: 'У резюме нет стоп-слов' };
  }

  const profile = buildResumeProfile(resumeId);

  if (profile === null) {
    return { checked: 0, rejected: 0, batches: 0, skippedReason: 'Резюме не найдено' };
  }

  const candidates = listVacanciesPendingAiFilter(listArtifactVacancyIds(resumeId));

  if (candidates.length === 0) {
    return { checked: 0, rejected: 0, batches: 0, skippedReason: 'Нет неотфильтрованных вакансий' };
  }

  const stopWordsText = stopWords.join(', ');
  let checked = 0;
  let rejected = 0;
  let batches = 0;

  for (let start = 0; start < candidates.length; start += BATCH_SIZE) {
    const batch = candidates.slice(start, start + BATCH_SIZE);
    const batchIds = new Set(batch.map((candidate) => candidate.id));

    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      {
        role: 'user',
        content: [
          `Стоп-слова кандидата: ${stopWordsText}`,
          `\nПрофиль резюме:\n${profile}`,
          `\nВакансии (JSON):\n${JSON.stringify(batch.map(toPromptVacancy))}`,
        ].join(''),
      },
    ];

    const { data } = await chatJson(messages, parseVacancyFilterPayload, {
      temperature: 0,
      maxTokens: 3000,
    });

    // Защита от галлюцинаций: применяем вердикты только по вакансиям из этого батча.
    const verdicts = data.filter((verdict) => batchIds.has(verdict.id));

    if (verdicts.length === 0) {
      throw new Error('Модель не вернула вердиктов по отправленным вакансиям');
    }

    applyVacancyAiVerdicts(verdicts);

    checked += verdicts.length;
    rejected += verdicts.filter((verdict) => verdict.rejected).length;
    batches++;

    onProgress?.(checked, candidates.length);
  }

  return { checked, rejected, batches, skippedReason: null };
}
