import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { OpenAICompatibleProvider } from '../providers/openai-compatible.js';

vi.mock('../index.js', () => ({
  logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

function okResponse(content: string) {
  return new Response(
    JSON.stringify({
      id: 'chatcmpl-1',
      object: 'chat.completion',
      created: 0,
      model: 'claude-opus-4-8',
      choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    }),
    { status: 200, headers: { 'content-type': 'application/json' } }
  );
}

function temperatureDeprecated400() {
  return new Response(
    JSON.stringify({
      error: {
        message: '`temperature` is deprecated for this model.',
        type: 'invalid_request_error',
        code: 'invalid_request',
        param: null,
      },
    }),
    { status: 400, headers: { 'content-type': 'application/json' } }
  );
}

describe('OpenAICompatibleProvider temperature handling', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('retries once without temperature when the upstream rejects it as deprecated', async () => {
    fetchMock
      .mockResolvedValueOnce(temperatureDeprecated400())
      .mockResolvedValueOnce(okResponse('OK'));

    const provider = new OpenAICompatibleProvider('claude-proxy', 'http://proxy/v1');
    const result = await provider.complete([{ role: 'user', content: 'hi' }], {
      model: 'claude-opus-4-8',
      maxTokens: 10,
      temperature: 0.1,
      jsonMode: false,
    });

    expect(result.text).toBe('OK');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstBody = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    const retryBody = JSON.parse(fetchMock.mock.calls[1]![1].body as string);
    expect(firstBody.temperature).toBe(0.1);
    expect('temperature' in retryBody).toBe(false);
  });

  it('does not retry on unrelated 400 errors', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'model not found' } }), { status: 400 })
    );

    const provider = new OpenAICompatibleProvider('claude-proxy', 'http://proxy/v1');
    await expect(
      provider.complete([{ role: 'user', content: 'hi' }], {
        model: 'ghost',
        maxTokens: 10,
        temperature: 0.1,
        jsonMode: false,
      })
    ).rejects.toThrow(/returned 400/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends the bearer key when configured', async () => {
    fetchMock.mockResolvedValueOnce(okResponse('OK'));

    const provider = new OpenAICompatibleProvider('claude-proxy', 'http://proxy/v1', 'sekret');
    await provider.complete([{ role: 'user', content: 'hi' }], {
      model: 'claude-sonnet-4-6',
      maxTokens: 10,
      temperature: 0.1,
      jsonMode: false,
    });

    const headers = fetchMock.mock.calls[0]![1].headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer sekret');
  });
});
