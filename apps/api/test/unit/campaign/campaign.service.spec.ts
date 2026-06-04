// tests/unit/campaign/campaign.service.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { CampaignService } from '../../../src/app/modules/dashboard/campaign/campaign.service';

const mockDb = {
  findCampaigns: vi.fn(),
  findCampaignById: vi.fn(),
};

describe('CampaignService', () => {
  let service: CampaignService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new CampaignService(mockDb as any, {} as any, {} as any);
  });

  it('returns paginated campaign list', async () => {
    const campaign = { campaign_id: 'abc', name: 'Test', status: 'confirmed', confidence: 0.9 };
    mockDb.findCampaigns.mockResolvedValue({
      items: [campaign],
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    });
    const result = await service.listCampaigns({ page: 1, limit: 20 } as any);
    expect(result.items).toHaveLength(1);
    expect(result.total).toBe(1);
    expect(result.page).toBe(1);
    expect(result.limit).toBe(20);
  });

  it('throws NotFoundException when campaign not found', async () => {
    mockDb.findCampaignById.mockResolvedValue(null);
    await expect(service.getCampaignById('nonexistent')).rejects.toThrow(NotFoundException);
  });

  it('returns campaign detail', async () => {
    const campaign = {
      campaign_id: 'abc',
      name: 'Test',
      status: 'confirmed',
      confidence: 0.9,
      confidence_breakdown: {},
      platforms: [],
      account_count: 100,
      observation_count: 500,
      first_seen: '2026-01-01',
      last_seen: '2026-05-01',
      narrative_summary: 'test',
      evidence_chain_summary: 'test',
      primary_narratives: [],
      primary_hashtags: [],
      coordination_types: [],
      mean_time_delta_s: 3,
      state_history: [],
      confirmed_at: null,
      confirmed_by: null,
      permalink: null,
      human_review_status: 'confirmed',
    };
    mockDb.findCampaignById.mockResolvedValue(campaign);
    const result = await service.getCampaignById('abc');
    expect(result.campaign_id).toBe('abc');
  });
});
