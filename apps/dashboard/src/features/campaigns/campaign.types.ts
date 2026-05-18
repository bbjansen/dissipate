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
  id: string
  name: string
  status: CampaignState
  confidence_score: number
  platforms: string[]
  account_count: number
  observation_count: number
  first_observed_at: string
  last_observed_at: string
  activity_sparkline: number[]
  dsar_flagged: boolean
}

export interface ConfidenceBreakdown {
  structural: number
  temporal: number
  content: number
  behavioral: number
}

export interface GuardianVoteDto {
  guardian_pseudonym: string
  decision: 'confirmed' | 'retracted' | 'abstained'
  bridging_score_at_review: number
  voted_at: string
}

export interface GuardianReviewDto {
  votes: GuardianVoteDto[]
  quorum_required: number
  panel_diversity_score: number
  weighted_vote: number
  consensus_reached: boolean
}

export interface CampaignDto extends CampaignListItemDto {
  confidence_breakdown: ConfidenceBreakdown
  peak_activity: string
  primary_narratives: string[]
  hashtags: string[]
  target_entities: string[]
  permalink_url: string | null
  recused: boolean
  guardian_review: GuardianReviewDto
  primary_account_pseudonym: string | null
}
