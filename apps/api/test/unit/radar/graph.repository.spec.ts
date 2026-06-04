import { describe, expect, it, vi } from 'vitest';
import { GraphRepository } from '../../../src/app/modules/radar/graph.repository';

function buildDs() {
  const qb: any = {};
  qb.insert = vi.fn().mockReturnValue(qb);
  qb.into = vi.fn().mockReturnValue(qb);
  qb.values = vi.fn().mockReturnValue(qb);
  qb.orUpdate = vi.fn().mockReturnValue(qb);
  qb.setParameter = vi.fn().mockReturnValue(qb);
  qb.execute = vi.fn().mockResolvedValue({});
  const repo = { createQueryBuilder: vi.fn(() => qb) };
  const ds = { getRepository: vi.fn(() => repo) };
  return { ds, repo, qb };
}

describe('GraphRepository (write-side)', () => {
  it('upsertRelationships returns 0 for an empty array without touching the DB', async () => {
    const { ds } = buildDs();
    const repo = new GraphRepository(ds as never);
    const inserted = await repo.upsertRelationships('u-1', 'x_twitter', []);
    expect(inserted).toBe(0);
    expect(ds.getRepository).not.toHaveBeenCalled();
  });

  it('upsertRelationships runs one INSERT per entry with ON CONFLICT DO UPDATE', async () => {
    const { ds, qb } = buildDs();
    const repo = new GraphRepository(ds as never);
    const inserted = await repo.upsertRelationships('u-1', 'x_twitter', [
      {
        target_author_id: 'a-1',
        target_screen_name: 'me',
        relationship: 'follows',
      },
      {
        target_author_id: 'a-2',
        relationship: 'followed_by',
      },
    ]);
    expect(inserted).toBe(2);
    expect(qb.insert).toHaveBeenCalledTimes(2);
    expect(qb.orUpdate).toHaveBeenCalledTimes(2);
  });

  it('upsertInteraction stamps source="extension" + relationship', async () => {
    const { ds, qb } = buildDs();
    const repo = new GraphRepository(ds as never);
    await repo.upsertInteraction('u-1', 'x_twitter', 'a-1', 'like', '2026-01-01T00:00:00Z');
    expect(qb.values).toHaveBeenCalledWith(
      expect.objectContaining({ relationship: 'like', source: 'extension' })
    );
  });
});
