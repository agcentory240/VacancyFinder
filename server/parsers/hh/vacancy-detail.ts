// Парсинг страницы карточки вакансии hh.ru: полный текст описания и признак
// «Вы откликнулись». Селекторы берутся из ./selectors.js.
import type { Page } from 'playwright';

import { HH_VACANCY_SELECTORS } from './selectors.js';

/** Результат разбора страницы вакансии. */
export interface ParsedVacancyDetail {
  /** Полный текст описания или null, если блок не найден. */
  fullText: string | null;
  /** true — на странице найден признак «Вы откликнулись». */
  responded: boolean;
}

/** Текст признака отклика на hh.ru; пробел может быть `&nbsp;`. */
const RESPONDED_PATTERN = /(^|\s)Вы\s+откликнулись(\s|$)/i;

/** Заменяет неразрывные пробелы на обычные. */
export function normalizeNbsp(value: string): string {
  return value.replace(/\u00a0/g, ' ');
}

/**
 * Приводит HTML-текст блока описания к читаемому виду:
 * нормализует пробелы и переносы, схлопывает пустые строки.
 */
export function cleanVacancyText(value: string): string {
  const normalized = normalizeNbsp(value).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim());
  const result: string[] = [];
  let emptyRun = 0;

  for (const line of lines) {
    if (line === '') {
      emptyRun++;
      if (emptyRun <= 1) {
        result.push(line);
      }
      continue;
    }

    emptyRun = 0;
    result.push(line);
  }

  return result.join('\n').trim();
}

/**
 * Открывает страницу вакансии и извлекает полный текст описания.
 * `innerText()` отдаёт уже очищенный от HTML текст, сохраняя переносы строк.
 */
export async function parseVacancyDetail(page: Page, url: string): Promise<ParsedVacancyDetail> {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });

  const bodyText = normalizeNbsp(
    await page
      .locator('body')
      .innerText()
      .catch(() => ''),
  );
  const responded = RESPONDED_PATTERN.test(bodyText);

  const description = page.locator(HH_VACANCY_SELECTORS.description).first();
  const exists = await description
    .count()
    .then((count) => count > 0)
    .catch(() => false);

  if (!exists) {
    return { fullText: null, responded };
  }

  const text = cleanVacancyText(
    await description
      .innerText()
      .catch(() => ''),
  );

  return { fullText: text || null, responded };
}
