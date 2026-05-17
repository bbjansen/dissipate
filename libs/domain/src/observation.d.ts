import type { PlatformType, ObservationType } from './enums.js';
/** What the extension syncs to the server (Tier 2). */
export interface ObservationSyncItem {
    platform: PlatformType;
    platform_post_id: string;
    platform_author_id: string;
    observed_at: string;
    obs_type: ObservationType;
    text_hash: string;
    text_length: number;
    text_excerpt: string | null;
    language: string;
    cc_who: string | null;
    cc_what: string | null;
    cc_whom: string | null;
    cc_citing: string | null;
    cc_sentiment: string | null;
    hashtags: string[];
    urls: string[];
    phash: string | null;
    dhash: string | null;
    stego_flag: boolean;
    stego_score: number | null;
    automation_score: number | null;
    coordination_score: number | null;
    collector_tier: 'tier2' | 'tier3';
    dp_epsilon: number;
}
/** Tier 3 — aggregate signals only, no individual observations. */
export interface Tier3SignalDto {
    platform: PlatformType;
    window_start: string;
    window_end: string;
    co_timing_count: number;
    co_url_count: number;
    text_hash_count: number;
    distinct_authors: number;
}
//# sourceMappingURL=observation.d.ts.map