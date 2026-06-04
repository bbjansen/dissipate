import { describe, it, expect } from 'vitest';
import { laplaceSample, laplaceNoise, laplaceNoiseVector, laplaceScale } from '../src/dp-noise.js';
import type { LaplaceRng } from '../src/dp-noise.js';

// Deterministic Mulberry32 PRNG for distributional tests.
function mulberry32(seed: number): LaplaceRng {
  let a = seed >>> 0;
  return {
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 0x1_0000_0000;
    },
  };
}

describe('laplaceScale', () => {
  it('returns sensitivity / epsilon', () => {
    expect(laplaceScale(2, 0.5)).toBe(4);
    expect(laplaceScale(1, 1)).toBe(1);
  });
  it('rejects non-positive inputs', () => {
    expect(() => laplaceScale(0, 1)).toThrow();
    expect(() => laplaceScale(-1, 1)).toThrow();
    expect(() => laplaceScale(1, 0)).toThrow();
    expect(() => laplaceScale(1, -1)).toThrow();
  });
});

describe('laplaceSample distribution', () => {
  it('has approximately zero mean and variance 2b^2 for large samples', () => {
    const rng = mulberry32(1234);
    const b = 1.0;
    const n = 50_000;
    let sum = 0;
    let sumSq = 0;
    for (let i = 0; i < n; i++) {
      const v = laplaceSample(b, rng);
      sum += v;
      sumSq += v * v;
    }
    const mean = sum / n;
    const variance = sumSq / n - mean * mean;
    // Theory: Laplace(0, b) has mean 0 and variance 2 b^2.
    expect(Math.abs(mean)).toBeLessThan(0.05);
    expect(Math.abs(variance - 2 * b * b)).toBeLessThan(0.2);
  });

  it('scales linearly with b', () => {
    const rng1 = mulberry32(42);
    const rng2 = mulberry32(42); // same seed -> same uniform draw
    expect(laplaceSample(2, rng1)).toBeCloseTo(laplaceSample(1, rng2) * 2, 8);
  });
});

describe('laplaceNoise / laplaceNoiseVector', () => {
  it('adds noise to a scalar', () => {
    const rng = mulberry32(7);
    const v = laplaceNoise(5, 1, 1, rng);
    expect(v).not.toBe(5);
    expect(Number.isFinite(v)).toBe(true);
  });

  it('returns a vector of the same length with independent draws', () => {
    const input = [1, 2, 3, 4, 5];
    const rng = mulberry32(99);
    const out = laplaceNoiseVector(input, 1, 1, rng);
    expect(out.length).toBe(input.length);
    // With independent noise the sequence is highly unlikely to be identical
    // to the input across all 5 components.
    expect(out.every((v, i) => v === input[i])).toBe(false);
  });
});
