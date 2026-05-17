/** Canonical score pushback payload — matches design spec §6.12 exactly. */
export interface ScoreEntry {
    account_pseudonym: string;
    automation_score: number;
    coordination_score: number;
    model_version: string;
    updated_at: string;
}
export interface ScorePushbackPayload {
    pushed_at: string;
    scores: ScoreEntry[];
}
export interface ScorePushbackDto {
    type: 'score_update' | 'campaign_alert' | 'model_update';
    entity_type: 'account' | 'observation' | 'campaign';
    entity_id: string;
    scores: {
        automation: number;
        coordination: number;
    };
    campaign?: {
        id: string;
        name: string;
        confidence: number;
    };
    timestamp: string;
}
//# sourceMappingURL=score-pushback.d.ts.map