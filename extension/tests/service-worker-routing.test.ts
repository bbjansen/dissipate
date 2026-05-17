import { describe, it, expect, vi, beforeEach } from 'vitest';
import { routeMessage } from '../src/background/service-worker';

describe('routeMessage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns handled=false for unrecognised message type', async () => {
    const result = await routeMessage({ type: 'DOES_NOT_EXIST', payload: null });
    expect(result.handled).toBe(false);
  });

  it('returns handled=false for OBSERVATION_BATCH when no HMAC key is set', async () => {
    const result = await routeMessage({ type: 'OBSERVATION_BATCH', payload: [] });
    expect(result.handled).toBe(false);
  });

  it('returns handled=true for SELECTOR_VALIDATION', async () => {
    const result = await routeMessage({ type: 'SELECTOR_VALIDATION', payload: {} });
    expect(result.handled).toBe(true);
  });
});
