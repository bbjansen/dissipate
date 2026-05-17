import type { PlatformType } from './enums.js';
export interface AccountDto {
    account_pseudonym: string;
    platform: PlatformType;
    automation_score: number;
    coordination_score: number;
    trust_score: number;
    followers: number | null;
    following: number | null;
    account_age_days: number | null;
    posting_regularity: number | null;
    last_seen_at: string;
    model_version: string;
}
//# sourceMappingURL=account.d.ts.map