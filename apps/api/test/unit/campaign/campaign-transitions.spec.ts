// tests/unit/campaign/campaign-transitions.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CampaignService } from '../../../src/app/modules/dashboard/campaign/campaign.service';

const mockDb = {
  findCampaigns: vi.fn(),
  findCampaignById: vi.fn(),
  transitionCampaignState: vi.fn(),
};
const mockAuditRepo = { logAction: vi.fn().mockResolvedValue({}) };
const mockAuditService = { log: vi.fn().mockResolvedValue(undefined) };
const mockQueue = { publishToExchange: vi.fn().mockResolvedValue(undefined) };

describe('CampaignService state transitions', () => {
  let service: CampaignService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new CampaignService(
      mockDb as any,
      mockAuditRepo as any,
      mockAuditService as any,
      mockQueue as any
    );
  });

  it('confirms a campaign under_review and publishes event', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', status: 'under_review' });
    mockDb.transitionCampaignState.mockResolvedValue({
      campaign_id: 'abc',
      status: 'confirmed',
      confirmed_at: '2026-05-17T00:00:00Z',
      confirmed_by: 'analyst@test.com',
    });
    const result = await service.confirmCampaign(
      'abc',
      { review_notes: 'Confirmed CIB activity.' },
      'analyst@test.com'
    );
    expect(result.status).toBe('confirmed');
    expect(mockQueue.publishToExchange).toHaveBeenCalledWith(
      'campaigns',
      'campaign.confirmed',
      expect.objectContaining({ campaign_id: 'abc' })
    );
  });

  it('throws ConflictException when confirming a campaign not in under_review', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', status: 'confirmed' });
    await expect(
      service.confirmCampaign('abc', { review_notes: 'test notes here' }, 'analyst@test.com')
    ).rejects.toThrow(ConflictException);
  });

  it('disputes a campaign and publishes event', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', status: 'under_review' });
    mockDb.transitionCampaignState.mockResolvedValue({
      campaign_id: 'abc',
      status: 'disputed',
      confirmed_at: '2026-05-17T00:00:00Z',
      confirmed_by: 'analyst@test.com',
    });
    const result = await service.disputeCampaign(
      'abc',
      { dispute_reason: 'Incorrect attribution clearly.' },
      'analyst@test.com'
    );
    expect(result.status).toBe('disputed');
    expect(mockQueue.publishToExchange).toHaveBeenCalledWith(
      'campaigns',
      'campaign.disputed',
      expect.any(Object)
    );
  });

  it('retracts a campaign (guardian role) and publishes event', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', status: 'confirmed' });
    mockDb.transitionCampaignState.mockResolvedValue({
      campaign_id: 'abc',
      status: 'retracted',
      confirmed_at: '2026-05-17T00:00:00Z',
      confirmed_by: 'guardian@test.com',
    });
    const result = await service.retractCampaign(
      'abc',
      { retraction_reason: 'Retracted after DSAR objection upheld completely.' },
      'guardian@test.com'
    );
    expect(result.status).toBe('retracted');
    expect(mockQueue.publishToExchange).toHaveBeenCalledWith(
      'campaigns',
      'campaign.retracted',
      expect.any(Object)
    );
  });

  it('opens a campaign in detected state → state becomes under_review', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', status: 'detected' });
    mockDb.transitionCampaignState.mockResolvedValue(undefined);
    // openCampaign resolves without returning a value (204 No Content)
    await expect(service.openCampaign('abc', 'analyst@test.com')).resolves.toBeUndefined();
    expect(mockDb.transitionCampaignState).toHaveBeenCalledWith(
      'abc',
      'under_review',
      {},
      'analyst@test.com'
    );
  });

  it('throws ConflictException when opening a campaign not in detected state', async () => {
    mockDb.findCampaignById.mockResolvedValue({ campaign_id: 'abc', status: 'confirmed' });
    await expect(service.openCampaign('abc', 'analyst@test.com')).rejects.toThrow(
      ConflictException
    );
    expect(mockDb.transitionCampaignState).not.toHaveBeenCalled();
  });
});
