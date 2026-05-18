export type CampaignState =
  | 'candidate'
  | 'detected'
  | 'under_review'
  | 'confirmed'
  | 'disputed'
  | 'retracted'
  | 'archived'
  | 'superseded'

export interface CampaignListItemDto {
  campaign_id: string
  name: string | null
  slug: string
  status: CampaignState
  coordination_score: number
  platforms: string[]
  account_count: number
  observation_count: number | null
  edge_count: number | null
  first_activity_at: string
  last_activity_at: string
  coordination_types: string[]
}

export interface ConfidenceBreakdown {
  structural: number | null
  temporal: number | null
  content: number | null
  behavioral: number | null
}

export interface CampaignDto extends CampaignListItemDto {
  confidence_structural: number | null
  confidence_temporal: number | null
  confidence_content: number | null
  confidence_behavioral: number | null
  peak_activity_at: string | null
  primary_narratives: string[] | null
  primary_hashtags: string[] | null
  primary_urls: string[] | null
  target_entities: string[] | null
  public_summary: string | null
  detected_by: string
  confirmed_by: string | null
  confirmed_at: string | null
  review_notes: string | null
}
