import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GuardianController } from '../../../src/app/modules/dashboard/guardian/guardian.controller';

const mockVoteService = { castVote: vi.fn() };
const mockCampaignService = { getGuardianQueue: vi.fn() };
const mockRabbitmq = { publishToExchange: vi.fn() };

const mockReq = (sub: string) => ({ user: { sub } });

describe('GuardianController', () => {
  let controller: GuardianController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new GuardianController(
      mockVoteService as any,
      mockCampaignService as any,
      mockRabbitmq as any
    );
  });

  it('getQueue calls campaignService.getGuardianQueue with user id', async () => {
    mockCampaignService.getGuardianQueue.mockResolvedValue([
      { campaign_id: 'c1', status: 'under_review', name: 'Test' },
    ]);
    const result = await controller.getQueue(mockReq('g1') as any);
    expect(mockCampaignService.getGuardianQueue).toHaveBeenCalledWith('g1');
    expect(Array.isArray(result)).toBe(true);
    expect((result as any[])[0].campaign_id).toBe('c1');
  });

  it('escalate publishes to RabbitMQ campaigns exchange and returns escalated_at', async () => {
    mockRabbitmq.publishToExchange.mockResolvedValue(undefined);
    const dto = {
      campaign_id: 'c1',
      escalation_reason: 'Needs senior review due to severity level.',
    };
    const result = await controller.escalate(dto as any, mockReq('g1') as any);
    expect(mockRabbitmq.publishToExchange).toHaveBeenCalledWith(
      'campaigns',
      'campaign.escalation',
      expect.objectContaining({
        campaign_id: 'c1',
        escalated_by: 'g1',
        reason: dto.escalation_reason,
      })
    );
    expect(result).toHaveProperty('campaign_id', 'c1');
    expect(result).toHaveProperty('escalated_at');
  });
});
