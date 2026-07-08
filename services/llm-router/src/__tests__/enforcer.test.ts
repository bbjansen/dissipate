import { describe, it, expect } from 'vitest';
import type { JsonSchema } from '../schema/validator.js';

// We test the pure functions from enforcer.ts directly.
// Since injectSchemaPrompt and buildSchemaDescription are not exported,
// we replicate their logic in isolated tests against the module's behavior.
// To test them properly, we import the full module and test the observable
// behavior through enforceSchema, or we re-implement the functions here
// for unit-level verification.

// Rather than modifying production code to export internals, we test the
// observable behavior by calling the functions through a small wrapper.

// First, let's extract the testable logic by importing the module and
// checking the message transformation behavior.

// We'll dynamically mock the logger since enforcer.ts imports it from ../index.js
import { vi } from 'vitest';

// Mock the logger before importing enforcer
vi.mock('../index.js', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

// Now we can test the pure functions by re-implementing them for unit testing.
// The actual functions are module-private, so we test the schema enforcement
// flow via enforceSchema with a mock pool.

import { enforceSchema, SchemaEnforcementError } from '../schema/enforcer.js';
import type { Message } from '../providers/types.js';
import type { ProviderPool } from '../pool/pool.js';
import type { LLMResult } from '../providers/types.js';

function mockResult(text: string): LLMResult {
  return {
    text,
    inputTokens: 10,
    outputTokens: 20,
    model: 'test-model',
    latencyMs: 100,
  };
}

function createMockPool(responses: string[]): ProviderPool {
  let callIndex = 0;
  return {
    complete: vi.fn(async (_tier: string, messages: Message[]) => {
      const text = responses[callIndex] ?? responses[responses.length - 1];
      callIndex++;
      return mockResult(text);
    }),
  } as unknown as ProviderPool;
}

const testSchema: JsonSchema = {
  name: 'test-schema',
  strict: true,
  schema: {
    type: 'object',
    properties: {
      result: { type: 'string' },
      confidence: { type: 'number' },
      level: { type: 'string', enum: ['low', 'medium', 'high'] },
    },
    required: ['result', 'confidence'],
  },
};

describe('enforceSchema', () => {
  it('injectSchemaPrompt adds schema to existing system message', async () => {
    const pool = createMockPool([JSON.stringify({ result: 'ok', confidence: 0.9 })]);

    const messages: Message[] = [
      { role: 'system', content: 'You are a classifier.' },
      { role: 'user', content: 'Classify this' },
    ];

    await enforceSchema(pool, messages, testSchema, {
      tier: 'triage',
      maxTokens: 100,
      temperature: 0,
      maxRetries: 0,
    });

    // Verify the pool was called with augmented messages
    const callArgs = (pool.complete as ReturnType<typeof vi.fn>).mock.calls[0];
    const sentMessages = callArgs[1] as Message[];
    const systemMsg = sentMessages.find((m) => m.role === 'system');
    expect(systemMsg).toBeDefined();
    expect(systemMsg!.content).toContain('You are a classifier.');
    expect(systemMsg!.content).toContain('Response Format (MANDATORY)');
    expect(systemMsg!.content).toContain('test-schema');
  });

  it('injectSchemaPrompt creates system message if none exists', async () => {
    const pool = createMockPool([JSON.stringify({ result: 'ok', confidence: 0.9 })]);

    const messages: Message[] = [{ role: 'user', content: 'Classify this' }];

    await enforceSchema(pool, messages, testSchema, {
      tier: 'triage',
      maxTokens: 100,
      temperature: 0,
      maxRetries: 0,
    });

    const callArgs = (pool.complete as ReturnType<typeof vi.fn>).mock.calls[0];
    const sentMessages = callArgs[1] as Message[];
    // Should have a system message now (injected)
    const systemMsg = sentMessages.find((m) => m.role === 'system');
    expect(systemMsg).toBeDefined();
    expect(systemMsg!.content).toContain('Response Format (MANDATORY)');
  });

  it('buildSchemaDescription formats enum fields correctly', async () => {
    const pool = createMockPool([JSON.stringify({ result: 'ok', confidence: 0.9 })]);

    const messages: Message[] = [
      { role: 'system', content: 'Base prompt' },
      { role: 'user', content: 'Test' },
    ];

    await enforceSchema(pool, messages, testSchema, {
      tier: 'triage',
      maxTokens: 100,
      temperature: 0,
      maxRetries: 0,
    });

    const callArgs = (pool.complete as ReturnType<typeof vi.fn>).mock.calls[0];
    const sentMessages = callArgs[1] as Message[];
    const systemContent = sentMessages.find((m) => m.role === 'system')!.content;

    // Should include enum values for the 'level' field
    expect(systemContent).toContain('"low"');
    expect(systemContent).toContain('"medium"');
    expect(systemContent).toContain('"high"');
    expect(systemContent).toContain('must be one of');
  });

  it('detects refusal responses starting with "I\'m sorry"', async () => {
    const pool = createMockPool(["I'm sorry, I cannot analyze this content."]);

    const messages: Message[] = [{ role: 'user', content: 'Classify this' }];

    await expect(
      enforceSchema(pool, messages, testSchema, {
        tier: 'triage',
        maxTokens: 100,
        temperature: 0,
        maxRetries: 0,
      })
    ).rejects.toThrow(SchemaEnforcementError);
  });

  it('detects refusal responses containing "i can\'t assist"', async () => {
    const pool = createMockPool(["I appreciate your request, but i can't assist with that."]);

    await expect(
      enforceSchema(pool, [{ role: 'user', content: 'test' }], testSchema, {
        tier: 'triage',
        maxTokens: 100,
        temperature: 0,
        maxRetries: 0,
      })
    ).rejects.toThrow(SchemaEnforcementError);
  });

  it('does not false-positive on valid JSON starting with "{"', async () => {
    const validJson = JSON.stringify({ result: 'ok', confidence: 0.95 });
    const pool = createMockPool([validJson]);

    const result = await enforceSchema(pool, [{ role: 'user', content: 'test' }], testSchema, {
      tier: 'triage',
      maxTokens: 100,
      temperature: 0,
      maxRetries: 0,
    });

    expect(result.data).toEqual({ result: 'ok', confidence: 0.95 });
    expect(result.attempts).toBe(1);
  });

  it('reattaches the prefilled "{" when the provider omits it (Anthropic prefill)', async () => {
    // The enforcer prefills an assistant "{" on attempt 1. Anthropic (and most
    // OpenAI-compatible providers) continue from it WITHOUT echoing the brace,
    // so the response body arrives without its opening "{". The enforcer must
    // reattach it rather than rejecting the response as non-JSON.
    const pool = createMockPool(['"result": "ok", "confidence": 0.9}']);

    const result = await enforceSchema(pool, [{ role: 'user', content: 'test' }], testSchema, {
      tier: 'triage',
      maxTokens: 100,
      temperature: 0,
      maxRetries: 0,
    });

    expect(result.data).toEqual({ result: 'ok', confidence: 0.9 });
    expect(result.attempts).toBe(1);
  });

  it('retries on validation failure then succeeds', async () => {
    const pool = createMockPool([
      '{"result": "ok"}', // missing required 'confidence'
      JSON.stringify({ result: 'fixed', confidence: 0.7 }),
    ]);

    const result = await enforceSchema(pool, [{ role: 'user', content: 'test' }], testSchema, {
      tier: 'triage',
      maxTokens: 100,
      temperature: 0,
      maxRetries: 1,
    });

    expect(result.data).toEqual({ result: 'fixed', confidence: 0.7 });
    expect(result.attempts).toBe(2);
  });

  it('throws after exhausting retries', async () => {
    const pool = createMockPool([
      '{"result": "ok"}', // always missing confidence
      '{"result": "ok"}',
    ]);

    await expect(
      enforceSchema(pool, [{ role: 'user', content: 'test' }], testSchema, {
        tier: 'triage',
        maxTokens: 100,
        temperature: 0,
        maxRetries: 0,
      })
    ).rejects.toThrow(SchemaEnforcementError);
  });
});
