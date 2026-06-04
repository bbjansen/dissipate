/**
 * Public data shapes consumed by FeedOverlayUI.render().
 */

export interface CoordinationAlert {
  alert_type: 'co_timing' | 'co_url' | 'text_hash_collision';
  platform_post_id_hash: string;
  involved_authors: string[];
  signal_strength: number;
  detected_at: string;
}

export interface OverlayData {
  botScore: number | null;
  coordinationAlert: CoordinationAlert | null;
  showTierUpgradePrompt: boolean;
}
