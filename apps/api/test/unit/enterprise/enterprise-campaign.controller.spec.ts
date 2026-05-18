// tests/unit/enterprise/enterprise-campaign.controller.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { EnterpriseCampaignController } from '../../../apps/api/src/app/modules/enterprise/enterprise-campaign.controller';

const mockCampaignRepo = {
  findAll: vi.fn(),
  findById: vi.fn(),
};
const mockStixExporter = {
  buildBundle: vi.fn(),
};

describe('EnterpriseCampaignController', () => {
  let controller: EnterpriseCampaignController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new EnterpriseCampaignController(mockCampaignRepo as any, mockStixExporter as any);
  });

  it('listCampaigns returns paginated data from repository', async () => {
    mockCampaignRepo.findAll.mockResolvedValue({
      data: [{ campaign_id: 'c1', name: 'Test', status: 'confirmed' }],
      meta: { cursor: 'c1', has_more: false },
    });
    const result = await controller.listCampaigns({ limit: '20' });
    expect(result.data).toHaveLength(1);
    expect(result.data[0].campaign_id).toBe('c1');
    expect(mockCampaignRepo.findAll).toHaveBeenCalledWith({ cursor: undefined, limit: 20 });
  });

  it('getCampaignStix calls stixExporter.buildBundle and returns the bundle', async () => {
    const campaign = { campaign_id: 'c1', coordination_score: 0.87, status: 'confirmed' };
    mockCampaignRepo.findById.mockResolvedValue(campaign);
    const bundle = { type: 'bundle', id: 'bundle--uuid', objects: [{ type: 'campaign' }] };
    mockStixExporter.buildBundle.mockReturnValue(bundle);
    const result = await controller.getCampaignStix('c1');
    expect(mockStixExporter.buildBundle).toHaveBeenCalledWith(campaign);
    expect(result.objects).toHaveLength(1);
  });

  it('getCampaignStix throws NotFoundException when campaign not found', async () => {
    mockCampaignRepo.findById.mockResolvedValue(null);
    await expect(controller.getCampaignStix('missing')).rejects.toThrow(NotFoundException);
  });
});
