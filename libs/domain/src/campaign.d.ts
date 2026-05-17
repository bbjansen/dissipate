import type { CampaignStatus } from './enums.js';
export interface CampaignDto {
    id: string;
    slug: string;
    status: CampaignStatus;
    confidence_score: number;
    first_activity: string;
    last_activity: string;
    member_count: number;
    narrative_summary: string | null;
    confirmed_at: string | null;
}
export interface CampaignEvidencePermalink {
    campaign_id: string;
    confidence_score: number;
    narrative_summary: string;
    evidence_summary: string;
    first_observed: string;
    last_observed: string;
    confirmed_at: string;
    member_count: number;
    confirming_analyst: string;
    signed_at: string;
    algorithm: 'HMAC-SHA256';
}
//# sourceMappingURL=campaign.d.ts.map