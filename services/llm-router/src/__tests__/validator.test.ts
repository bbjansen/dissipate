import { describe, it, expect } from 'vitest';
import { validateResponse, type JsonSchema } from '../schema/validator.js';

const basicSchema: JsonSchema = {
  name: 'test',
  strict: true,
  schema: {
    type: 'object',
    properties: {
      label: { type: 'string' },
      score: { type: 'number' },
      category: { type: 'string', enum: ['low', 'medium', 'high'] },
    },
    required: ['label', 'score'],
  },
};

const nestedSchema: JsonSchema = {
  name: 'nested',
  strict: true,
  schema: {
    type: 'object',
    properties: {
      meta: {
        type: 'object',
        properties: {
          source: { type: 'string' },
          priority: { type: 'string', enum: ['p0', 'p1', 'p2'] },
        },
        required: ['source'],
      },
    },
    required: ['meta'],
  },
};

const arraySchema: JsonSchema = {
  name: 'array-test',
  strict: true,
  schema: {
    type: 'object',
    properties: {
      tags: {
        type: 'array',
        items: { type: 'string', enum: ['bot', 'human', 'unknown'] },
      },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            status: { type: 'string', enum: ['active', 'inactive'] },
          },
          required: ['name', 'status'],
        },
      },
    },
    required: ['tags'],
  },
};

describe('validateResponse', () => {
  it('accepts valid JSON matching the schema', () => {
    const result = validateResponse(
      JSON.stringify({ label: 'test', score: 0.8, category: 'high' }),
      basicSchema
    );
    expect(result.error).toBeNull();
    expect(result.data).toEqual({ label: 'test', score: 0.8, category: 'high' });
  });

  it('rejects invalid JSON', () => {
    const result = validateResponse('not json at all', basicSchema);
    expect(result.data).toBeNull();
    expect(result.error).toContain('Invalid JSON');
  });

  it('rejects non-object JSON (array)', () => {
    const result = validateResponse('[1, 2, 3]', basicSchema);
    expect(result.data).toBeNull();
    expect(result.error).toBe('Response is not a JSON object');
  });

  it('fails when a required field is missing', () => {
    const result = validateResponse(JSON.stringify({ label: 'test' }), basicSchema);
    expect(result.data).toBeNull();
    expect(result.error).toContain('Missing required field: score');
  });

  it('fails when an enum value is invalid', () => {
    const result = validateResponse(
      JSON.stringify({ label: 'test', score: 0.5, category: 'extreme' }),
      basicSchema
    );
    expect(result.data).toBeNull();
    expect(result.error).toContain('must be one of');
    expect(result.error).toContain('extreme');
  });

  it('strips markdown ```json fences', () => {
    const wrapped = '```json\n{"label":"test","score":0.5}\n```';
    const result = validateResponse(wrapped, basicSchema);
    expect(result.error).toBeNull();
    expect(result.data).toEqual({ label: 'test', score: 0.5 });
  });

  it('strips markdown ``` fences without language hint', () => {
    const wrapped = '```\n{"label":"test","score":0.5}\n```';
    const result = validateResponse(wrapped, basicSchema);
    expect(result.error).toBeNull();
    expect(result.data).toEqual({ label: 'test', score: 0.5 });
  });

  it('validates nested objects', () => {
    const result = validateResponse(
      JSON.stringify({ meta: { source: 'api', priority: 'p0' } }),
      nestedSchema
    );
    expect(result.error).toBeNull();
    expect(result.data).toEqual({ meta: { source: 'api', priority: 'p0' } });
  });

  it('fails on missing required field in nested object', () => {
    const result = validateResponse(JSON.stringify({ meta: { priority: 'p0' } }), nestedSchema);
    expect(result.data).toBeNull();
    expect(result.error).toContain('Missing required field: meta.source');
  });

  it('fails on invalid enum in nested object', () => {
    const result = validateResponse(
      JSON.stringify({ meta: { source: 'api', priority: 'p99' } }),
      nestedSchema
    );
    expect(result.data).toBeNull();
    expect(result.error).toContain('must be one of');
  });

  it('strips invalid enum values from arrays', () => {
    const result = validateResponse(
      JSON.stringify({ tags: ['bot', 'invalid', 'human'] }),
      arraySchema
    );
    expect(result.error).toBeNull();
    // 'invalid' should be stripped
    expect(result.data!.tags).toEqual(['bot', 'human']);
  });

  it('strips invalid items from object arrays instead of rejecting', () => {
    const input = {
      tags: ['bot'],
      items: [
        { name: 'a', status: 'active' },
        { name: 'b', status: 'invalid_status' }, // invalid enum -> stripped
        { name: 'c', status: 'inactive' },
      ],
    };
    const result = validateResponse(JSON.stringify(input), arraySchema);
    expect(result.error).toBeNull();
    expect(result.data!.items).toEqual([
      { name: 'a', status: 'active' },
      { name: 'c', status: 'inactive' },
    ]);
  });

  it('accepts valid JSON with optional fields omitted', () => {
    const result = validateResponse(JSON.stringify({ label: 'test', score: 0.3 }), basicSchema);
    expect(result.error).toBeNull();
    expect(result.data).toEqual({ label: 'test', score: 0.3 });
  });
});
