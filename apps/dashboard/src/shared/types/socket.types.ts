export interface ScoreUpdatePayload {
  pushed_at: string
  scores: Array<{
    account_pseudonym: string
    automation_score: number
    coordination_score: number
    model_version: string
    updated_at: string
  }>
}

export interface CampaignAlertPayload {
  campaign_id: string
  alert_type: string
  message: string
  triggered_at: string
}

export interface CampaignStateResetPayload {
  campaign_ids: string[]
  reason: string
  model_version: string
}
