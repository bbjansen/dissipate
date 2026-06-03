import { describe, it, expect } from 'vitest';

import {
  secureUniform,
  sampleLaplace,
  sampleGaussian,
  noisyCount,
} from '../src/shared/crypto/dp-noise';

describe('secureUniform', () => {
  it('always returns a value strictly between 0 and 1', () => {
    for (let i = 0; i < 10_000; i++) {
      const u = secureUniform();
      expect(Number.isFinite(u)).toBe(true);
      expect(u).toBeGreaterThan(0);
      expect(u).toBeLessThan(1);
    }
  });

  it('produces an approximately uniform distribution', () => {
    const samples = 50_000;
    const bins = 10;
    const counts = new Array<number>(bins).fill(0);
    for (let i = 0; i < samples; i++) {
      const u = secureUniform();
      counts[Math.min(bins - 1, Math.floor(u * bins))]!++;
    }
    const expected = samples / bins;
    // Tolerance: each bin should be within +/- 10% of the expected count.
    for (const count of counts) {
      expect(Math.abs(count - expected) / expected).toBeLessThan(0.1);
    }
  });
});

describe('sampleLaplace', () => {
  it('produces samples with approximately the correct mean and variance', () => {
    const mu = 0;
    const b = 2;
    const samples = 30_000;
    let sum = 0;
    let sumSquares = 0;
    for (let i = 0; i < samples; i++) {
      const x = sampleLaplace(mu, b);
      expect(Number.isFinite(x)).toBe(true);
      sum += x;
      sumSquares += x * x;
    }
    const mean = sum / samples;
    const variance = sumSquares / samples - mean * mean;
    // Theoretical mean = mu = 0 (allow +/- 0.1 with 30k samples and b=2).
    expect(Math.abs(mean)).toBeLessThan(0.1);
    // Theoretical variance = 2 * b^2 = 8. Allow 10% slack.
    expect(Math.abs(variance - 8)).toBeLessThan(8 * 0.1);
  });

  it('never returns +/- Infinity even across many draws', () => {
    for (let i = 0; i < 100_000; i++) {
      const x = sampleLaplace(0, 1);
      expect(Number.isFinite(x)).toBe(true);
    }
  });

  it('rejects non-positive scale', () => {
    expect(() => sampleLaplace(0, 0)).toThrow();
    expect(() => sampleLaplace(0, -1)).toThrow();
    expect(() => sampleLaplace(0, Number.POSITIVE_INFINITY)).toThrow();
    expect(() => sampleLaplace(0, Number.NaN)).toThrow();
  });
});

describe('sampleGaussian', () => {
  it('produces samples with approximately the correct mean and stddev', () => {
    const mu = 5;
    const sigma = 3;
    const samples = 30_000;
    let sum = 0;
    let sumSquares = 0;
    for (let i = 0; i < samples; i++) {
      const x = sampleGaussian(mu, sigma);
      expect(Number.isFinite(x)).toBe(true);
      sum += x;
      sumSquares += x * x;
    }
    const mean = sum / samples;
    const variance = sumSquares / samples - mean * mean;
    expect(Math.abs(mean - mu)).toBeLessThan(0.1);
    expect(Math.abs(variance - sigma * sigma)).toBeLessThan(sigma * sigma * 0.1);
  });

  it('rejects non-positive sigma', () => {
    expect(() => sampleGaussian(0, 0)).toThrow();
    expect(() => sampleGaussian(0, -2)).toThrow();
  });
});

describe('noisyCount', () => {
  it('throws on non-positive epsilon', () => {
    expect(() => noisyCount(10, 1, 0)).toThrow();
    expect(() => noisyCount(10, 1, -1)).toThrow();
  });

  it('throws on non-positive sensitivity', () => {
    expect(() => noisyCount(10, 0, 1)).toThrow();
    expect(() => noisyCount(10, -1, 1)).toThrow();
  });

  it('produces finite outputs', () => {
    for (let i = 0; i < 1000; i++) {
      const v = noisyCount(42, 1, 0.5);
      expect(Number.isFinite(v)).toBe(true);
    }
  });
});
