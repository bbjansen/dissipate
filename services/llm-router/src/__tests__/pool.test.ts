import { describe, it, expect, vi, afterEach } from 'vitest';
import { Slot, CircuitState } from '../pool/slot.js';
import { ProviderPool, ProvidersExhaustedError } from '../pool/pool.js';
import type { AppConfig } from '../config.js';
import type { LLMProvider, LLMResult, Message, CompletionOptions } from '../providers/types.js';

function createMockProvider(name: string, shouldFail = false): LLMProvider {
  return {
    name,
    complete: vi.fn(
      async (_messages: Message[], _options: CompletionOptions): Promise<LLMResult> => {
        if (shouldFail) throw new Error(`${name} failed`);
        return {
          text: `response from ${name}`,
          inputTokens: 10,
          outputTokens: 20,
          model: _options.model,
          latencyMs: 50,
        };
      }
    ),
    healthCheck: vi.fn(async () => !shouldFail),
    listModels: vi.fn(async () => ['model-a']),
  };
}

describe('Slot circuit breaker', () => {
  it('starts in closed state and is available', () => {
    const provider = createMockProvider('test');
    const slot = new Slot(provider, 'model-a', 3, 5000);

    expect(slot.circuitState).toBe(CircuitState.Closed);
    expect(slot.isAvailable()).toBe(true);
  });

  it('opens after reaching the failure threshold', () => {
    const provider = createMockProvider('test');
    const slot = new Slot(provider, 'model-a', 3, 5000);

    slot.recordFailure();
    expect(slot.circuitState).toBe(CircuitState.Closed);
    expect(slot.isAvailable()).toBe(true);

    slot.recordFailure();
    expect(slot.circuitState).toBe(CircuitState.Closed);

    slot.recordFailure();
    expect(slot.circuitState).toBe(CircuitState.Open);
    expect(slot.isAvailable()).toBe(false);
  });

  it('transitions to half-open after probe interval elapses', () => {
    const provider = createMockProvider('test');
    const slot = new Slot(provider, 'model-a', 2, 100); // 100ms probe interval

    slot.recordFailure();
    slot.recordFailure();
    expect(slot.circuitState).toBe(CircuitState.Open);
    expect(slot.isAvailable()).toBe(false);

    // Advance time past the probe interval
    vi.useFakeTimers();
    vi.advanceTimersByTime(150);

    expect(slot.isAvailable()).toBe(true);
    expect(slot.circuitState).toBe(CircuitState.HalfOpen);

    vi.useRealTimers();
  });

  it('resets to closed on success', () => {
    const provider = createMockProvider('test');
    const slot = new Slot(provider, 'model-a', 2, 100);

    slot.recordFailure();
    slot.recordFailure();
    expect(slot.circuitState).toBe(CircuitState.Open);

    // Simulate probe succeeding
    vi.useFakeTimers();
    vi.advanceTimersByTime(150);
    slot.isAvailable(); // transitions to half-open
    slot.recordSuccess();

    expect(slot.circuitState).toBe(CircuitState.Closed);
    expect(slot.isAvailable()).toBe(true);

    vi.useRealTimers();
  });

  it('toStatus returns correct provider info', () => {
    const provider = createMockProvider('my-provider');
    const slot = new Slot(provider, 'gpt-4', 3, 5000);

    slot.recordFailure();
    const status = slot.toStatus();

    expect(status.provider).toBe('my-provider');
    expect(status.model).toBe('gpt-4');
    expect(status.state).toBe('closed');
    expect(status.failures).toBe(1);
  });
});

// For pool tests we need to mock the logger and config
vi.mock('../index.js', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

// We can't easily instantiate ProviderPool without a full config, so we test
// the pool's complete() logic by creating a minimal mock that replicates
// the round-robin and circuit-breaker skip behavior.
describe('ProviderPool round-robin behavior', () => {
  // We test the pool logic indirectly through Slot interactions since
  // ProviderPool requires AppConfig with provider configs. Instead we
  // verify the slot-level behavior that the pool relies on.

  it('round-robins: multiple slots get called in sequence', async () => {
    const providers = [
      createMockProvider('provider-a'),
      createMockProvider('provider-b'),
      createMockProvider('provider-c'),
    ];

    const slots = providers.map((p) => new Slot(p, 'model-a', 3, 5000));

    // Simulate pool round-robin: iterate through slots
    const results: string[] = [];
    for (let i = 0; i < 6; i++) {
      const idx = i % slots.length;
      const slot = slots[idx];
      if (slot.isAvailable()) {
        const result = await slot.provider.complete([], {
          model: slot.model,
          maxTokens: 100,
          temperature: 0,
          jsonMode: false,
        });
        slot.recordSuccess();
        results.push(result.text);
      }
    }

    // Each provider should be called twice
    expect(results).toEqual([
      'response from provider-a',
      'response from provider-b',
      'response from provider-c',
      'response from provider-a',
      'response from provider-b',
      'response from provider-c',
    ]);
  });

  it('skips slots with open circuits', async () => {
    const providerA = createMockProvider('provider-a');
    const providerB = createMockProvider('provider-b');

    const slotA = new Slot(providerA, 'model-a', 2, 60000);
    const slotB = new Slot(providerB, 'model-a', 2, 60000);
    const slots = [slotA, slotB];

    // Trip slotA's circuit breaker
    slotA.recordFailure();
    slotA.recordFailure();
    expect(slotA.circuitState).toBe(CircuitState.Open);

    // Round-robin should skip slotA
    const results: string[] = [];
    for (let attempt = 0; attempt < slots.length; attempt++) {
      const slot = slots[attempt];
      if (!slot.isAvailable()) continue;

      const result = await slot.provider.complete([], {
        model: slot.model,
        maxTokens: 100,
        temperature: 0,
        jsonMode: false,
      });
      slot.recordSuccess();
      results.push(result.text);
    }

    expect(results).toEqual(['response from provider-b']);
    expect(providerA.complete).not.toHaveBeenCalled();
  });
});

describe('ProviderPool.complete exhaustion', () => {
  const cfg: AppConfig = {
    port: 3457,
    maxRetries: 0,
    providers: [
      {
        name: 'claude-proxy',
        type: 'openai-compatible',
        baseUrl: 'http://unit-test-router/v1',
        apiKey: 'k',
        models: ['m'],
      },
    ],
    ollamaModel: 'qwen3:4b',
    tiers: {
      triage: { model: 'm', maxTokens: 10 },
      full: { model: 'm', maxTokens: 10 },
      detection: { model: 'm', maxTokens: 10 },
    },
    circuitBreaker: { failureThreshold: 5, probeIntervalMs: 60_000 },
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('throws ProvidersExhaustedError (not a synthetic 200) when every slot fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      })
    );
    const pool = new ProviderPool(cfg);

    await expect(
      pool.complete('full', [{ role: 'user', content: 'hi' }], {
        maxTokens: 10,
        temperature: 0,
        jsonMode: false,
      })
    ).rejects.toBeInstanceOf(ProvidersExhaustedError);
  });
});
