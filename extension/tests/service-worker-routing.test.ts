import { describe, it, expect, vi, beforeEach } from 'vitest';
import { routeMessage } from '../src/background/service-worker';

describe('routeMessage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns handled=false for unrecognised message type', () => {
    const result = routeMessage({ type: 'DOES_NOT_EXIST', payload: null });
    expect(result.handled).toBe(false);
  });

  it('returns handled=true for OBSERVATION_BATCH', () => {
    const result = routeMessage({ type: 'OBSERVATION_BATCH', payload: [] });
    expect(result.handled).toBe(true);
  });

  it('returns handled=true for SELECTOR_VALIDATION', () => {
    const result = routeMessage({ type: 'SELECTOR_VALIDATION', payload: {} });
    expect(result.handled).toBe(true);
  });
});
