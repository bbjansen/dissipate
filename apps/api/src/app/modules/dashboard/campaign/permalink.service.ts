import * as crypto from 'crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { CampaignRepository } from './campaign.repository';

function sortKeysDeep(obj: unknown): unknown {
  if (Array.isArray(obj)) return obj.map(sortKeysDeep);
  if (obj !== null && typeof obj === 'object') {
    return Object.keys(obj as object)
      .sort()
      .reduce(
        (acc, key) => {
          acc[key] = sortKeysDeep((obj as Record<string, unknown>)[key]);
          return acc;
        },
        {} as Record<string, unknown>
      );
  }
  return obj;
}

@Injectable()
export class PermalinkService {
  constructor(private readonly campaignRepo: CampaignRepository) {}

  computeBundleHash(bundle: Record<string, unknown>): string {
    const canonical = JSON.stringify(sortKeysDeep(bundle));
    return crypto.createHash('sha256').update(canonical).digest('hex');
  }

  async getPermalink(campaignId: string) {
    const campaign = await this.campaignRepo.findCampaignById(campaignId);
    if (!campaign) throw new NotFoundException(`Campaign ${campaignId} not found`);
    if (campaign.status !== 'confirmed') {
      throw new NotFoundException('Permalink only available for confirmed campaigns');
    }

    const snapshot = {
      coordination_score: campaign.coordination_score,
      public_summary: campaign.public_summary,
      timeline: {
        first_activity_at: campaign.first_activity_at,
        last_activity_at: campaign.last_activity_at,
        confirmed_at: campaign.confirmed_at,
      },
      account_count: campaign.account_count,
      confirmed_by: campaign.confirmed_by,
    };

    const hash = this.computeBundleHash(snapshot as unknown as Record<string, unknown>);

    return {
      campaign_id: campaignId,
      permalink_hash: hash,
      algorithm: 'SHA-256' as const,
      snapshot,
    };
  }

  async getEvidenceByHash(hash: string) {
    throw new NotFoundException(`Evidence hash ${hash} not found`);
  }
}
