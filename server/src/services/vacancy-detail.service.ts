// Сбор полного текста вакансий через браузер.
// Для вакансий «Не размечено» открывает карточку hh.ru, забирает текст блока
// `.vacancy-description`, проверяет признак «Вы откликнулись», пишет описание
// в JSON-артефакт резюме и в таблицу vacancies.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import {
  closeHhBrowser,
  getHhContext,
  getResumeArtifactsDir,
} from '../../parsers/hh/login-hh.js';
import {
  parseVacancyDetail,
  type ParsedVacancyDetail,
} from '../../parsers/hh/vacancy-detail.js';
import {
  listVacanciesPendingDetail,
  updateVacancyFullText,
  type VacancyDetailCandidate,
} from '../db/repositories/vacancy.repository.js';

/** Пауза между запросами к hh.ru в мс; по умолчанию 1000. */
function requestDelayMs(): number {
  const raw = Number(process.env.HH_REQUEST_DELAY_MS);

  return Number.isInteger(raw) && raw >= 0 ? raw : 1000;
}

/** Headless-режим браузера; `PARSER_HEADLESS=false` открывает окно. */
function isHeadless(): boolean {
  return (process.env.PARSER_HEADLESS ?? 'true').trim().toLowerCase() !== 'false';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Обновляет JSON-артефакт вакансии, сохраняя уже существующие поля.
 * Файл: `resume/<resume_id>/vacancies/hh.ru/<vacancy_id>.json`.
 */
function saveDetailArtifact(
  resumeId: number,
  candidate: VacancyDetailCandidate,
  detail: ParsedVacancyDetail,
): void {
  const dir = path.join(getResumeArtifactsDir(resumeId), 'vacancies', 'hh.ru');
  mkdirSync(dir, { recursive: true });

  const file = path.join(dir, `${candidate.id}.json`);
  let payload: Record<string, unknown> = {
    id: candidate.id,
    url: candidate.url,
    name: candidate.name,
    company: candidate.company,
    description: null,
  };

  if (existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8')) as unknown;

      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...(parsed as Record<string, unknown>) };
      }
    } catch {
      // Повреждённый файл перезаписываем корректным содержимым.
    }
  }

  payload.vacancy_full_text = detail.fullText ?? '';
  payload.responded = detail.responded;

  writeFileSync(file, JSON.stringify(payload, null, 2), 'utf8');
}

/** Результат сбора полного текста вакансий. */
export interface VacancyDetailParseResult {
  /** Сколько вакансий получили описание. */
  parsed: number;
  /** Сколько вакансий пропущено: блок описания не найден. */
  skipped: number;
  /** Сколько вакансий не удалось обработать из-за ошибки. */
  errors: number;
}

/**
 * Открывает карточки вакансий «Не размечено» и собирает полный текст.
 * Браузер резюме открывается один раз на проход и закрывается в `finally`.
 */
export async function parseVacanciesDetails(params: {
  resumeId: number;
  /** Ограничить выборку вакансиями, прошедшими предварительный отбор. */
  vacancyIds?: readonly string[];
  /** Колбэк прогресса: сколько вакансий обработано из всего найденного. */
  onProgress?: (processed: number, total: number) => void;
}): Promise<VacancyDetailParseResult> {
  const candidates = listVacanciesPendingDetail(params.vacancyIds);

  if (candidates.length === 0) {
    return { parsed: 0, skipped: 0, errors: 0 };
  }

  const delay = requestDelayMs();
  const context = await getHhContext(params.resumeId, { headless: isHeadless() });
  const page = context.pages()[0] ?? (await context.newPage());

  let parsed = 0;
  let skipped = 0;
  let errors = 0;

  try {
    for (let index = 0; index < candidates.length; index++) {
      const candidate = candidates[index];

      if (!candidate) {
        continue;
      }

      try {
        const detail = await parseVacancyDetail(page, candidate.url);

        saveDetailArtifact(params.resumeId, candidate, detail);

        if (detail.fullText === null) {
          skipped++;
        } else {
          updateVacancyFullText(candidate.id, detail.fullText, detail.responded);
          parsed++;
        }
      } catch {
        errors++;
      }

      params.onProgress?.(index + 1, candidates.length);

      if (delay > 0 && index < candidates.length - 1) {
        await sleep(delay);
      }
    }
  } finally {
    await closeHhBrowser(params.resumeId).catch(() => undefined);
  }

  return { parsed, skipped, errors };
}
