/**
 * Feed filter type definitions.
 *
 * Pure declarative types consumed by the matcher and the orchestrator. Kept
 * separate so the matcher and value resolver can depend on a leaf module.
 */

export interface FilterRule {
  id: string;
  type: string; // 'automation_score' | 'account_age' | 'text' | 'source' | 'location' | 'coordinated'
  operator: string; // '>' | '<' | '=' | 'contains'
  value: string;
  action: 'flag' | 'hide' | 'allow';
  enabled: boolean;
}

export type FilterAction = 'flag' | 'hide' | 'allow' | null;

/**
 * Fields extracted from a RawObservation for rule evaluation.
 * Kept as a flat struct so callers can map from any observation shape.
 */
export interface ObservationFields {
  rawText: string | null;
  botScore: number | null;
  accountCreationDate: string | null;
  sourceApp: string | null;
  location: string | null;
  followers: number | null;
  following: number | null;
  hasUrl: boolean;
  hasMedia: boolean;
  likes: number;
  reposts: number;
  views: number;
  hashtags: string[];
  obsType: string | null; // 'post' | 'reply' | 'repost' | 'quote'
  language: string | null;
  possiblySensitive: boolean;
  platform: string | null;
  coordinationScore: number | null;
  identicalPostCount: number | null;
}

export interface FilterResult {
  action: FilterAction;
  matchedRule: FilterRule | null;
  matchedValue: string;
}
