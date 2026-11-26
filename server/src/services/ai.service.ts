// Клиент DeepSeek API: chat-запросы, JSON-режим, таймауты и ретраи.
// Промпты и режимы сюда не входят — только транспорт и нормализация ответа.
import { getDeepSeekConfig, type DeepSeekConfig } from '../config.js';

export type ChatRole = 'system' | 'user' | 'assistant';

/** Сообщение в формате OpenAI-совместимого chat API. */
export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export type ChatResponseFormat = 'text' | 'json';

export interface ChatOptions {
  /** Переопределяет DEEPSEEK_MODEL. */
  model?: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: ChatResponseFormat;
  /** Внешний сигнал отмены запроса. */
  signal?: AbortSignal;
}

export interface ChatUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ChatResult {
  content: string;
  model: string;
  finishReason: string | null;
  usage: ChatUsage | null;
}

export interface ChatJsonResult<T> {
  data: T;
  result: ChatResult;
}

export type AiErrorCode =
  | 'AI_NOT_CONFIGURED'
  | 'AI_INVALID_REQUEST'
  | 'AI_UNAUTHORIZED'
  | 'AI_RATE_LIMITED'
  | 'AI_UPSTREAM'
  | 'AI_TIMEOUT'
  | 'AI_ABORTED'
  | 'AI_INVALID_RESPONSE';

interface AiErrorDetails {
  status?: number | null;
  retryAfterMs?: number | null;
  retryable?: boolean;
  cause?: unknown;
}

/** Ошибка работы с ИИ: единый тип для всех слоёв. */
export class AiError extends Error {
  readonly code: AiErrorCode;
  readonly status: number | null;
  readonly retryAfterMs: number | null;
  readonly isRetryable: boolean;

  constructor(code: AiErrorCode, message: string, details: AiErrorDetails = {}) {
    super(message, { cause: details.cause });
    this.name = 'AiError';
    this.code = code;
    this.status = details.status ?? null;
    this.retryAfterMs = details.retryAfterMs ?? null;
    this.isRetryable = details.retryable ?? false;
  }
}

const DEFAULT_TEMPERATURE = 0.2;
const RETRY_BASE_DELAY_MS = 500;
const RETRY_MAX_DELAY_MS = 8_000;
const RETRYABLE_STATUSES = new Set([408, 409, 425, 429, 500, 502, 503, 504]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function errorName(error: unknown): string {
  if (isRecord(error) && typeof error.name === 'string') {
    return error.name;
  }

  return '';
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function backoffDelayMs(attempt: number): number {
  const base = Math.min(RETRY_BASE_DELAY_MS * 2 ** attempt, RETRY_MAX_DELAY_MS);

  return Math.round(base * (0.5 + Math.random() / 2));
}

function invalidResponse(message: string, cause?: unknown): AiError {
  return new AiError('AI_INVALID_RESPONSE', message, { cause });
}

function parseUsage(value: unknown): ChatUsage | null {
  if (!isRecord(value)) {
    return null;
  }

  const {
    prompt_tokens: promptTokens,
    completion_tokens: completionTokens,
    total_tokens: totalTokens,
  } = value;

  if (
    typeof promptTokens !== 'number' ||
    typeof completionTokens !== 'number' ||
    typeof totalTokens !== 'number'
  ) {
    return null;
  }

  return { promptTokens, completionTokens, totalTokens };
}

/** Разбирает ответ chat/completions, не доверяя его форме. */
function parseChatResponse(body: unknown): ChatResult {
  if (!isRecord(body)) {
    throw invalidResponse('Пустой ответ DeepSeek.');
  }

  const choice = Array.isArray(body.choices) ? body.choices[0] : undefined;
  const message = isRecord(choice) ? choice.message : undefined;

  if (!isRecord(message) || typeof message.content !== 'string') {
    throw invalidResponse('В ответе DeepSeek нет текста сообщения.');
  }

  return {
    content: message.content,
    model: typeof body.model === 'string' ? body.model : '',
    finishReason:
      isRecord(choice) && typeof choice.finish_reason === 'string' ? choice.finish_reason : null,
    usage: parseUsage(body.usage),
  };
}

function readRetryAfterMs(headers: Headers): number | null {
  const raw = headers.get('retry-after');

  if (!raw) {
    return null;
  }

  const seconds = Number(raw);

  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, RETRY_MAX_DELAY_MS);
  }

  const date = Date.parse(raw);

  if (!Number.isNaN(date)) {
    return Math.min(Math.max(date - Date.now(), 0), RETRY_MAX_DELAY_MS);
  }

  return null;
}

/** Достаёт человекочитаемое описание ошибки из тела ответа. */
async function readErrorDetail(response: Response): Promise<string> {
  try {
    const text = (await response.text()).trim();

    if (!text) {
      return '';
    }

    const body: unknown = JSON.parse(text);

    if (isRecord(body) && isRecord(body.error) && typeof body.error.message === 'string') {
      return body.error.message.slice(0, 300);
    }

    return text.slice(0, 300);
  } catch {
    return '';
  }
}

async function toHttpError(response: Response): Promise<AiError> {
  const status = response.status;
  const retryAfterMs = readRetryAfterMs(response.headers);
  const detail = await readErrorDetail(response);

  if (status === 401 || status === 403) {
    return new AiError(
      'AI_UNAUTHORIZED',
      'DeepSeek отклонил ключ API. Проверьте DEEPSEEK_API_KEY.',
      { status },
    );
  }

  if (status === 429) {
    return new AiError('AI_RATE_LIMITED', 'DeepSeek ограничил частоту запросов.', {
      status,
      retryAfterMs,
      retryable: true,
    });
  }

  const message = detail
    ? `DeepSeek вернул ошибку ${status}: ${detail}`
    : `DeepSeek вернул ошибку ${status}.`;

  return new AiError('AI_UPSTREAM', message, {
    status,
    retryAfterMs,
    retryable: RETRYABLE_STATUSES.has(status),
  });
}

function buildSignal(timeoutMs: number, external?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);

  return external ? AbortSignal.any([timeout, external]) : timeout;
}

async function requestCompletion(
  messages: readonly ChatMessage[],
  options: ChatOptions,
  config: DeepSeekConfig,
): Promise<ChatResult> {
  const signal = buildSignal(config.timeoutMs, options.signal);

  const payload: Record<string, unknown> = {
    model: options.model ?? config.model,
    messages: messages.map((message) => ({ role: message.role, content: message.content })),
    temperature: options.temperature ?? DEFAULT_TEMPERATURE,
    stream: false,
  };

  if (options.maxTokens !== undefined) {
    payload.max_tokens = options.maxTokens;
  }

  if (options.responseFormat === 'json') {
    payload.response_format = { type: 'json_object' };
  }

  let response: Response;

  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${config.apiKey ?? ''}`,
      },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    const name = errorName(error);

    if (name === 'TimeoutError' || name === 'AbortError') {
      if (options.signal?.aborted) {
        throw new AiError('AI_ABORTED', 'Запрос к DeepSeek отменён.', { cause: error });
      }

      throw new AiError('AI_TIMEOUT', `DeepSeek не ответил за ${config.timeoutMs} мс.`, {
        retryable: true,
        cause: error,
      });
    }

    throw new AiError('AI_UPSTREAM', 'Не удалось соединиться с DeepSeek.', {
      retryable: true,
      cause: error,
    });
  }

  if (!response.ok) {
    throw await toHttpError(response);
  }

  let text: string;

  try {
    text = await response.text();
  } catch (error) {
    throw new AiError('AI_UPSTREAM', 'Не удалось прочитать ответ DeepSeek.', {
      retryable: true,
      cause: error,
    });
  }

  let body: unknown;

  try {
    body = JSON.parse(text);
  } catch (error) {
    throw invalidResponse('DeepSeek вернул не-JSON ответ.', error);
  }

  return parseChatResponse(body);
}

/**
 * Отправляет сообщения в DeepSeek и возвращает ответ.
 * Ретраит 429/5xx/таймауты/сетевые сбои, уважает `Retry-After`.
 */
export async function chat(
  messages: readonly ChatMessage[],
  options: ChatOptions = {},
): Promise<ChatResult> {
  if (messages.length === 0) {
    throw new AiError('AI_INVALID_REQUEST', 'Список сообщений пуст.');
  }

  const config = getDeepSeekConfig();

  if (!config.apiKey) {
    throw new AiError('AI_NOT_CONFIGURED', 'Не задан DEEPSEEK_API_KEY в server/.env.');
  }

  let attempt = 0;

  for (;;) {
    try {
      return await requestCompletion(messages, options, config);
    } catch (error) {
      if (!(error instanceof AiError) || !error.isRetryable || attempt >= config.maxRetries) {
        throw error;
      }

      const waitMs = error.retryAfterMs ?? backoffDelayMs(attempt);
      attempt += 1;
      await delay(waitMs);
    }
  }
}

/** Снимает обёртку ```json ... ```, если модель её добавила. */
function stripCodeFence(content: string): string {
  const trimmed = content.trim();

  if (!trimmed.startsWith('```')) {
    return trimmed;
  }

  return trimmed
    .replace(/^```[a-zA-Z]*\s*/, '')
    .replace(/\s*```$/, '')
    .trim();
}

/**
 * Запрос с ответом в JSON. `parse` — валидатор/парсер схемы ответа;
 * его исключение превращается в `AI_INVALID_RESPONSE`.
 */
export async function chatJson<T>(
  messages: readonly ChatMessage[],
  parse: (value: unknown) => T,
  options: ChatOptions = {},
): Promise<ChatJsonResult<T>> {
  const result = await chat(messages, { ...options, responseFormat: 'json' });

  let parsed: unknown;

  try {
    parsed = JSON.parse(stripCodeFence(result.content));
  } catch (error) {
    throw invalidResponse('Модель вернула невалидный JSON.', error);
  }

  try {
    return { data: parse(parsed), result };
  } catch (error) {
    throw invalidResponse('Ответ модели не соответствует ожидаемой схеме.', error);
  }
}
