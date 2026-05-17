export interface CampaignAlertDto {
  event: 'campaign_alert';
  campaign_id: string;
  name: string;
  status: 'detected' | 'confirmed' | 'escalated' | 'resolved';
  confidence: number;
  account_count: number;
  observation_count: number;
  platforms: string[];
  narrative_category?: string;
  timestamp: string;
}
