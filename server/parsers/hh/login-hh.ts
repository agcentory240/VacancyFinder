import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type BrowserContext } from 'playwright';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

/** Каталог persistent-профиля Chromium для hh.ru. В git не попадает. */
export const HH_PROFILE_DIR = path.resolve(currentDir, '../../profiles/hh');

/**
 * Общий persistent-контекст hh.ru на процесс.
 * Открывается один раз и переиспользуется всеми задачами.
 */
let hhContext: BrowserContext | null = null;

/** Возвращает общий контекст, создавая его при первом обращении. */
export async function getHhContext(): Promise<BrowserContext> {
  if (hhContext) return hhContext;

  const context = await chromium.launchPersistentContext(HH_PROFILE_DIR, {
    headless: false, // первый раз обязательно false, чтобы войти руками
  });
  hhContext = context;

  // Если браузер закрыли руками — сбрасываем ссылку, чтобы не держать мёртвый контекст.
  context.on('close', () => {
    if (hhContext === context) hhContext = null;
  });

  return context;
}

/**
 * Открывает hh.ru в переданном контексте.
 * Контекстом владеет вызывающая сторона; здесь он не закрывается.
 */
export async function openHhLogin(
  context: BrowserContext,
  url = 'https://hh.ru',
): Promise<{ profileDir: string }> {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(url);

  return { profileDir: HH_PROFILE_DIR };
}

/** Закрывает общий контекст. Возвращает false, если открытого контекста не было. */
export async function closeHhBrowser(): Promise<boolean> {
  if (!hhContext) return false;

  const context = hhContext;
  hhContext = null;
  await context.close();

  return true;
}
