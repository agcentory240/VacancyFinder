import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AiError, chatJson } from './ai.service.js';

function completionResponse(
  content: string,
  finishReason: string | null,
  extra: { reasoningContent?: string; completionTokens?: number } = {},
): Response {
  return new Response(
    JSON.stringify({
      model: 'deepseek-flash',
      choices: [
        {
          message: { content, reasoning_content: extra.reasoningContent },
          finish_reason: finishReason,
        },
      ],
      usage: {
        prompt_tokens: 100,
        completion_tokens: extra.completionTokens ?? 10,
        total_tokens: 110,
      },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

describe('chatJson', () => {
  beforeEach(() => {
    process.env.DEEPSEEK_API_KEY = 'test-key';
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    delete process.env.DEEPSEEK_API_KEY;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('возвращает данные при валидном JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => completionResponse('{"results":[{"id":"1"}]}', 'stop')),
    );

    const { data } = await chatJson([{ role: 'user', content: 'hi' }], (value) => value);

    expect(data).toEqual({ results: [{ id: '1' }] });
  });

  it('thinking: false передаёт в запрос отключение рассуждений', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      completionResponse('{"results":[]}', 'stop'),
    );
    vi.stubGlobal('fetch', fetchMock);

    await chatJson([{ role: 'user', content: 'hi' }], (value) => value, { thinking: false });

    const init = fetchMock.mock.calls[0]?.[1];
    const payload = JSON.parse(String(init?.body)) as Record<string, unknown>;

    expect(payload.thinking).toEqual({ type: 'disabled' });
  });

  it('без thinking в запросе нет параметра thinking', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      completionResponse('{"results":[]}', 'stop'),
    );
    vi.stubGlobal('fetch', fetchMock);

    await chatJson([{ role: 'user', content: 'hi' }], (value) => value);

    const init = fetchMock.mock.calls[0]?.[1];
    const payload = JSON.parse(String(init?.body)) as Record<string, unknown>;

    expect(payload).not.toHaveProperty('thinking');
  });

  it('пустой ответ превращается в AI_INVALID_RESPONSE с подсказкой про лимит', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => completionResponse('', 'length')));

    const error: unknown = await chatJson([{ role: 'user', content: 'hi' }], () => null).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(AiError);
    expect((error as AiError).code).toBe('AI_INVALID_RESPONSE');
    expect((error as AiError).message).toContain('пустой ответ');
    expect((error as AiError).message).toContain('max_tokens');
    expect((error as AiError).message).toContain('completion_tokens=10');
  });

  it('пустой ответ с reasoning сообщает, что бюджет ушёл в рассуждения', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        completionResponse('', 'length', {
          reasoningContent: 'Долгие рассуждения модели',
          completionTokens: 8000,
        }),
      ),
    );

    const error: unknown = await chatJson([{ role: 'user', content: 'hi' }], () => null).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(AiError);
    expect((error as AiError).message).toContain('reasoning');
    expect((error as AiError).message).toContain('completion_tokens=8000');
  });

  it('обрезанный JSON сообщает причину обрезки и фрагмент', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => completionResponse('{"results":[{"id":"1","rejected":tr', 'length')),
    );

    const error: unknown = await chatJson([{ role: 'user', content: 'hi' }], () => null).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(AiError);
    expect((error as AiError).message).toContain('невалидный JSON');
    expect((error as AiError).message).toContain('max_tokens');
    expect((error as AiError).message).toContain('{"results"');
  });
});
