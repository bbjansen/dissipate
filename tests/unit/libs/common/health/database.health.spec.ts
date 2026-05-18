import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DatabaseHealthIndicator } from '../../../../../libs/common/health/database.health';

describe('DatabaseHealthIndicator', () => {
  let indicator: DatabaseHealthIndicator;
  let mockDb: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockDb = { execute: vi.fn() };
    indicator = new DatabaseHealthIndicator(mockDb);
  });

  it('should report healthy when SELECT 1 succeeds', async () => {
    mockDb.execute.mockResolvedValueOnce({ rows: [{ result: 1 }] });
    const result = await indicator.isHealthy('database');
    expect(result).toEqual({ database: { status: 'up' } });
  });

  it('should throw when query fails', async () => {
    mockDb.execute.mockRejectedValueOnce(new Error('Connection refused'));
    await expect(indicator.isHealthy('database')).rejects.toThrow();
  });
});
