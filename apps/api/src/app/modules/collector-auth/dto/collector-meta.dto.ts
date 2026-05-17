export type CollectorTier = 'free' | 'pro' | 'analyst' | 'enterprise';

export class CollectorMetaDto {
  collector_id: string;
  tier: CollectorTier;
  trust_score: number;
}
