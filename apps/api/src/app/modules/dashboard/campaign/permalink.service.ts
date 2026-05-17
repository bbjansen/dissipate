// apps/api/src/app/modules/dashboard/campaign/permalink.service.ts
import * as crypto from 'crypto';
import { Injectable, NotFoundException } from '@nestjs/common';

/**
 * Recursively sorts all object keys so that JSON.stringify produces a
 * canonical (deterministic) representation regardless of insertion order.
 * Arrays are preserved as-is (element order is significant in STIX bundles).
 */
function sortKeysDeep(obj: unknown): unknown {
  if (Array.isArray(obj)) return obj.map(sortKeysDeep);
  if (obj !== null && typeof obj === 'object') {
    return Object.keys(obj as object).sort().reduce((acc, key) => {
      acc[key] = sortKeysDeep((obj as Record<string, unknown>)[key]);
      return acc;
    }, {} as Record<string, unknown>);
  }
  return obj;
}

@Injectable()
export class PermalinkService {
  constructor(private readonly db: any) {}

  computeBundleHash(bundle: Record<string, unknown>): string {
    const canonical = JSON.stringify(sortKeysDeep(bundle));
    return crypto.createHash('sha256').update(canonical).digest('hex');
  }

  async getPermalink(campaignId: string) {
    const campaign = await this.db.findCampaignById(campaignId);
    if (!campaign) throw new NotFoundException(`Campaign ${campaignId} not found`);
    if (campaign.status !== 'confirmed') {
      throw new NotFoundException('Permalink only available for confirmed campaigns');
    }

    const record = await this.db.findOrCreatePermalink(campaignId);
    return {
      campaign_id: campaignId,
      permalink_url: record.permalink_url,
      verify_url: `${record.permalink_url}/verify`,
      signed_at: record.signed_at,
      algorithm: 'SHA-256' as const,
      snapshot: {
        confidence: campaign.confidence,
        narrative_summary: campaign.narrative_summary,
        evidence_chain_summary: campaign.evidence_chain_summary,
        timeline: {
          first_seen: campaign.first_seen,
          last_seen: campaign.last_seen,
          confirmed_at: campaign.confirmed_at,
        },
        account_count: campaign.account_count,
        confirmed_by: campaign.confirmed_by,
      },
    };
  }

  async getEvidenceByHash(hash: string) {
    const record = await this.db.findPermalinkByHash(hash);
    if (!record) throw new NotFoundException(`Evidence hash ${hash} not found`);
    return record;
  }
}
