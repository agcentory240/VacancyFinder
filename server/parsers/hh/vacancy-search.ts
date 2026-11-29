// Парсинг одной страницы выдачи вакансий hh.ru браузером.
// Селекторы берутся из ./selectors.js; в этом файле их нет.
import type { Locator, Page } from 'playwright';

import { HH_SERP_SELECTORS } from './selectors.js';

/** Данные одной карточки вакансии, извлечённые из выдачи. */
export interface ParsedVacancy {
  /** ID вакансии hh.ru (из ссылки на страницу вакансии). */
  id: string;
  /** Абсолютный URL карточки вакансии; null — ссылку извлечь не удалось. */
  url: string | null;
  /** Название вакансии. */
  name: string;
  /** Компания или null, если скрыта. */
  company: string | null;
  /** Описание из снаппетов (обязанности + требования) или null. */
  description: string | null;
}

/** Итог разбора страницы: список вакансий или признак конца выдачи. */
export type SerpPageResult =
  | { kind: 'page'; vacancies: ParsedVacancy[] }
  | { kind: 'end' };

function normalizeText(value: string | null): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

/** Читает текст локатора; при отсутствии элемента или ошибке — null. */
async function readText(locator: Locator): Promise<string | null> {
  try {
    if ((await locator.count()) === 0) {
      return null;
    }

    return await locator.textContent();
  } catch {
    return null;
  }
}

/**
 * Открывает URL выдачи и разбирает карточки вакансий.
 * `end` возвращается при 404, отсутствии контейнера выдачи или пустой странице —
 * это сигнал, что страницы по текущей фразе закончились.
 */
export async function parseSerpPage(page: Page, url: string): Promise<SerpPageResult> {
  const response = await page.goto(url, {
    waitUntil: 'domcontentloaded',
    timeout: 30_000,
  });

  if (response?.status() === 404) {
    return { kind: 'end' };
  }

  const content = page.locator(HH_SERP_SELECTORS.content).first();
  const hasContent = await content
    .count()
    .then((count) => count > 0)
    .catch(() => false);

  if (!hasContent) {
    return { kind: 'end' };
  }

  const cards = page.locator(HH_SERP_SELECTORS.item);
  const count = await cards.count();
  const vacancies: ParsedVacancy[] = [];

  for (let index = 0; index < count; index++) {
    const card = cards.nth(index);
    const href = await card
      .locator(HH_SERP_SELECTORS.title)
      .first()
      .getAttribute('href')
      .catch(() => null);
    const matched = href ? /\/vacancy\/(\d+)/.exec(href) : null;
    const id = matched?.[1];

    if (!id) {
      continue;
    }

    const name = normalizeText(await readText(card.locator(HH_SERP_SELECTORS.titleText).first()));
    const company = normalizeText(await readText(card.locator(HH_SERP_SELECTORS.company).first()));
    const responsibility = normalizeText(
      await readText(card.locator(HH_SERP_SELECTORS.responsibility).first()),
    );
    const requirement = normalizeText(
      await readText(card.locator(HH_SERP_SELECTORS.requirement).first()),
    );
    const description = [responsibility, requirement].filter(Boolean).join('\n\n');

    let vacancyUrl: string | null = null;

    if (href) {
      try {
        vacancyUrl = new URL(href, 'https://hh.ru').toString();
      } catch {
        vacancyUrl = null;
      }
    }

    vacancies.push({
      id,
      url: vacancyUrl,
      name: name || `Вакансия ${id}`,
      company: company || null,
      description: description || null,
    });
  }

  if (vacancies.length === 0) {
    return { kind: 'end' };
  }

  return { kind: 'page', vacancies };
}
