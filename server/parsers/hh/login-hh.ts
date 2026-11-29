import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type BrowserContext } from 'playwright';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

/** Корневой каталог артефактов резюме: `<корень проекта>/resume`. В git не попадает. */
const RESUME_DIR = path.resolve(currentDir, '../../../resume');

/** Имя каталога persistent-профиля Chromium внутри каталога резюме. */
const PROFILE_DIR_NAME = 'browser-profile';

/** Проверяет ID резюме; невалидный ID — ошибка вызывающей стороны. */
function assertResumeId(resumeId: number): void {
  if (!Number.isInteger(resumeId) || resumeId <= 0) {
    throw new Error(`Некорректный ID резюме: ${resumeId}`);
  }
}

/** Корневой каталог артефактов всех резюме: `<корень проекта>/resume`. */
export function getResumeArtifactsRoot(): string {
  return RESUME_DIR;
}

/**
 * Каталог артефактов резюме: `resume/<resume_id>`.
 * Здесь хранятся профиль браузера и результаты парсинга.
 */
export function getResumeArtifactsDir(resumeId: number): string {
  assertResumeId(resumeId);

  return path.join(RESUME_DIR, String(resumeId));
}

/**
 * Каталог persistent-профиля браузера конкретного резюме:
 * `resume/<resume_id>/browser-profile`.
 */
export function getBrowserProfileDir(resumeId: number): string {
  return path.join(getResumeArtifactsDir(resumeId), PROFILE_DIR_NAME);
}

/**
 * true, если профиль уже создан: каталог существует и содержит данные
 * (cookies, сессии поисковых сайтов).
 */
export function isBrowserProfileCreated(resumeId: number): boolean {
  const dir = getBrowserProfileDir(resumeId);

  if (!existsSync(dir)) {
    return false;
  }

  try {
    return readdirSync(dir).length > 0;
  } catch {
    return false;
  }
}

/** Открытые контексты по ID резюме. */
const contexts = new Map<number, BrowserContext>();

/** Запуски в процессе, чтобы не открыть профиль дважды параллельно. */
const pending = new Map<number, Promise<BrowserContext>>();

/**
 * Возвращает persistent-контекст резюме, создавая его при первом обращении.
 * Один контекст на резюме на процесс.
 */
export async function getHhContext(
  resumeId: number,
  options: { headless?: boolean } = {},
): Promise<BrowserContext> {
  const existing = contexts.get(resumeId);

  if (existing) {
    return existing;
  }

  const inFlight = pending.get(resumeId);

  if (inFlight) {
    return inFlight;
  }

  const profileDir = getBrowserProfileDir(resumeId);
  mkdirSync(profileDir, { recursive: true });

  const launching = chromium
    .launchPersistentContext(profileDir, {
      headless: options.headless ?? false,
    })
    .then((context) => {
      contexts.set(resumeId, context);

      // Если браузер закрыли руками — сбрасываем ссылку на мёртвый контекст.
      context.on('close', () => {
        if (contexts.get(resumeId) === context) {
          contexts.delete(resumeId);
        }
      });

      return context;
    });

  pending.set(resumeId, launching);

  try {
    return await launching;
  } finally {
    pending.delete(resumeId);
  }
}

/**
 * Открывает страницу авторизации в профиле резюме.
 * Контекстом владеет вызывающая сторона; здесь он не закрывается.
 */
export async function openHhLogin(
  resumeId: number,
  url = 'https://hh.ru',
): Promise<{ profileDir: string }> {
  const context = await getHhContext(resumeId, { headless: false });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(url);

  return { profileDir: getBrowserProfileDir(resumeId) };
}

/** Закрывает контекст резюме. Возвращает false, если открытого контекста не было. */
export async function closeHhBrowser(resumeId: number): Promise<boolean> {
  const context = contexts.get(resumeId);

  if (!context) {
    return false;
  }

  contexts.delete(resumeId);
  await context.close();

  return true;
}

/** Закрывает все открытые контексты. Возвращает количество закрытых. */
export async function closeAllHhBrowsers(): Promise<number> {
  const all = [...contexts.values()];

  contexts.clear();

  await Promise.all(
    all.map((context) => context.close().catch(() => undefined)),
  );

  return all.length;
}
