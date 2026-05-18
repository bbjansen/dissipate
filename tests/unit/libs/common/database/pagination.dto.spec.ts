import { describe, it, expect } from 'vitest';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { PaginatedQuery, PaginatedResponse } from '../../../../../libs/common/database/pagination.dto';

describe('PaginatedQuery', () => {
  it('should have defaults page=1, limit=20', () => {
    const query = plainToInstance(PaginatedQuery, {});
    expect(query.page).toBe(1);
    expect(query.limit).toBe(20);
    expect(query.skip).toBe(0);
  });

  it('should compute skip from page and limit', () => {
    const query = plainToInstance(PaginatedQuery, { page: 3, limit: 10 });
    expect(query.skip).toBe(20);
  });

  it('should reject page < 1', async () => {
    const query = plainToInstance(PaginatedQuery, { page: 0 });
    const errors = await validate(query);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('should reject limit > 100', async () => {
    const query = plainToInstance(PaginatedQuery, { limit: 200 });
    const errors = await validate(query);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('should accept valid page and limit', async () => {
    const query = plainToInstance(PaginatedQuery, { page: 2, limit: 50 });
    const errors = await validate(query);
    expect(errors).toHaveLength(0);
  });
});

describe('PaginatedResponse', () => {
  it('should compute totalPages and hasNextPage', () => {
    const response = new PaginatedResponse(['a', 'b', 'c'], 10, 1, 3);
    expect(response.items).toEqual(['a', 'b', 'c']);
    expect(response.total).toBe(10);
    expect(response.totalPages).toBe(4);
    expect(response.hasNextPage).toBe(true);
    expect(response.hasPreviousPage).toBe(false);
  });

  it('should report hasPreviousPage on page > 1', () => {
    const response = new PaginatedResponse([], 10, 2, 5);
    expect(response.hasPreviousPage).toBe(true);
  });

  it('should report no next page on last page', () => {
    const response = new PaginatedResponse([], 10, 2, 5);
    expect(response.hasNextPage).toBe(false);
  });

  it('should handle empty results', () => {
    const response = new PaginatedResponse([], 0, 1, 20);
    expect(response.totalPages).toBe(0);
    expect(response.hasNextPage).toBe(false);
    expect(response.hasPreviousPage).toBe(false);
  });
});
