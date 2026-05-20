export interface RadarEventResponse {
  id: string;
  watchlist_item_id: string | null;
  alert_type: string;
  severity: string;
  title: string;
  body: string;
  detection_data: Record<string, unknown>;
  channel: string | null;
  delivered_at: string | null;
  created_at: string;
}

export interface RadarEventStatsResponse {
  total: number;
  by_type: Record<string, number>;
  by_watchlist_item: Record<string, number>;
}

export interface RadarTrendDataPoint {
  timestamp: string;
  volume: number;
  sentiment: number | null;
}
