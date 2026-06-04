import { describe, expect, it, vi } from 'vitest';
import { AccountUpserter } from '../../../src/app/modules/observation/ingestion/writers/account.upserter';

describe('AccountUpserter', () => {
  it('runs an INSERT ... ON CONFLICT DO UPDATE on accounts', async () => {
    const tx = { query: vi.fn().mockResolvedValue(undefined) };
    const upserter = new AccountUpserter();

    await upserter.upsert(tx as never, 'author-1', 'x_twitter');

    expect(tx.query).toHaveBeenCalledTimes(1);
    const [sql, params] = tx.query.mock.calls[0]!;
    expect(sql).toMatch(/INSERT INTO accounts/);
    expect(sql).toMatch(/ON CONFLICT/);
    expect(params).toEqual(['author-1', 'x_twitter']);
  });
});
