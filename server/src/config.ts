// Конфигурация сервера. Читается один раз при импорте: `server/.env` подгружается,
// значения валидируются и приводятся к нужным типам.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Путь к `server/.env` (файл вне git, может отсутствовать). */
const ENV_FILE = fileURLToPath(new URL('../.env', import.meta.url));

if (existsSync(ENV_FILE)) {
  process.loadEnvFile(ENV_FILE);
}

const DEFAULT_DEEPSEEK_BASE_URL = 'https://api.deepseek.com';
const DEFAULT_DEEPSEEK_MODEL = 'deepseek-flash';
const DEFAULT_DEEPSEEK_TIMEOUT_MS = 120_000;
const DEFAULT_DEEPSEEK_MAX_RETRIES = 3;

/** Настройки клиента DeepSeek. */
export interface DeepSeekConfig {
  /** API-ключ; `null`, если переменная не задана. */
  apiKey: string | null;
  baseUrl: string;
  model: string;
  timeoutMs: number;
  /** Количество повторов после первой неудачной попытки. */
  maxRetries: number;
}

/** Читает непустую строковую переменную окружения. */
function readString(name: string, fallback: string): string {
  const value = process.env[name]?.trim();

  return value ? value : fallback;
}

/** Читает положительное целое из окружения; при мусоре — значение по умолчанию. */
function readPositiveInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();

  if (!raw) {
    return fallback;
  }

  const parsed = Number(raw);

  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Возвращает настройки DeepSeek. Читаются лениво, поэтому отсутствие ключа
 * не роняет сервер: ошибка возникает только при вызове ИИ.
 */
export function getDeepSeekConfig(): DeepSeekConfig {
  return {
    apiKey: process.env.DEEPSEEK_API_KEY?.trim() || null,
    baseUrl: readString('DEEPSEEK_API_BASE_URL', DEFAULT_DEEPSEEK_BASE_URL).replace(/\/+$/, ''),
    model: readString('DEEPSEEK_MODEL', DEFAULT_DEEPSEEK_MODEL),
    timeoutMs: readPositiveInt('DEEPSEEK_TIMEOUT_MS', DEFAULT_DEEPSEEK_TIMEOUT_MS),
    maxRetries: readPositiveInt('DEEPSEEK_MAX_RETRIES', DEFAULT_DEEPSEEK_MAX_RETRIES),
  };
}

/** true, если ключ DeepSeek задан. */
export function isDeepSeekConfigured(): boolean {
  return getDeepSeekConfig().apiKey !== null;
}
