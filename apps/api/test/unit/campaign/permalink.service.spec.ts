// tests/unit/campaign/permalink.service.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as crypto from 'crypto';
import { NotFoundException } from '@nestjs/common';
import { PermalinkService } from '../../../apps/api/src/app/modules/dashboard/campaign/permalink.service';

const mockDb = {
  findCampaignById: vi.fn(),
  findOrCreatePermalink: vi.fn(),
  findPermalinkByHash: vi.fn(),
};

describe('PermalinkService', () => {
  let service: PermalinkService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PermalinkService(mockDb as any);
  });

  it('generates deterministic SHA-256 hash from canonical bundle JSON', () => {
    const bundle = { id: 'bundle--123', type: 'bundle', objects: [] };
    const hash1 = service.computeBundleHash(bundle);
    const hash2 = service.computeBundleHash(bundle);
    expect(hash1).toBe(hash2);
    expect(hash1).toMatch(/^[a-f0-9]{64}$/); // 256-bit hex
  });

  it('canonical JSON is key-sorted to ensure determinism (top-level keys)', () => {
    const bundleA = { type: 'bundle', id: 'bundle--123', objects: [] };
    const bundleB = { id: 'bundle--123', type: 'bundle', objects: [] };
    expect(service.computeBundleHash(bundleA)).toBe(service.computeBundleHash(bundleB));
  });

  it('canonical JSON is key-sorted recursively for nested objects', () => {
    const bundleA = {
      type: 'bundle',
      id: 'bundle--123',
      meta: { z_field: 'z', a_field: 'a', nested: { z_inner: 1, a_inner: 2 } },
    };
    const bundleB = {
      id: 'bundle--123',
      type: 'bundle',
      meta: { a_field: 'a', nested: { a_inner: 2, z_inner: 1 }, z_field: 'z' },
    };
    // Same content, different key ordering at multiple depths — must produce same hash
    expect(service.computeBundleHash(bundleA)).toBe(service.computeBundleHash(bundleB));
  });

  it('returns permalink URL for confirmed campaign', async () => {
    const campaign = { campaign_id: 'abc', status: 'confirmed', name: 'Test', confidence: 0.9,
      narrative_summary: 'test', evidence_chain_summary: 'test', confirmed_by: 'analyst',
      confirmed_at: '2026-05-17', first_seen: '2026-01-01', last_seen: '2026-05-01',
      account_count: 100 };
    mockDb.findCampaignById.mockResolvedValue(campaign);
    mockDb.findOrCreatePermalink.mockResolvedValue({
      hash: 'a'.repeat(64), permalink_url: 'https://dissipate.io/c/abc', signed_at: '2026-05-17T00:00:00Z',
    });
    const result = await service.getPermalink('abc');
    expect(result.permalink_url).toContain('dissipate.io');
    expect(result.algorithm).toBe('SHA-256');
  });

  it('throws NotFoundException for unconfirmed campaign', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', status: 'under_review' });
    await expect(service.getPermalink('abc')).rejects.toThrow(NotFoundException);
  });

  it('resolves evidence by hash', async () => {
    const hash = 'b'.repeat(64);
    mockDb.findPermalinkByHash.mockResolvedValue({ campaign_id: 'abc', bundle_snapshot: '{}' });
    const result = await service.getEvidenceByHash(hash);
    expect(result.campaign_id).toBe('abc');
  });

  it('throws NotFoundException for unknown hash', async () => {
    mockDb.findPermalinkByHash.mockResolvedValue(null);
    await expect(service.getEvidenceByHash('c'.repeat(64))).rejects.toThrow(NotFoundException);
  });
});
