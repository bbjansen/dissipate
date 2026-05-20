import { describe, it, expect, vi, beforeEach } from 'vitest';
import { routeMessage } from '../src/background/message-router';

// Stub ensureHmacKey for tests
const ensureHmacKey = vi.fn().mockResolvedValue(undefined);

describe('routeMessage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns handled=false for unrecognised message type', async () => {
    const result = await routeMessage({ type: 'DOES_NOT_EXIST', payload: null }, ensureHmacKey);
    expect(result.handled).toBe(false);
  });

  it('returns handled=false for OBSERVATION_BATCH when no HMAC key is set', async () => {
    const result = await routeMessage({ type: 'OBSERVATION_BATCH', payload: [] }, ensureHmacKey);
    expect(result.handled).toBe(false);
  });

  it('returns handled=true for SELECTOR_VALIDATION', async () => {
    const result = await routeMessage({ type: 'SELECTOR_VALIDATION', payload: {} }, ensureHmacKey);
    expect(result.handled).toBe(true);
  });
});
