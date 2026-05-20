export interface WatchlistItemResponse {
  id: string;
  item_type: string;
  item_value: string;
  label: string | null;
  enabled: boolean;
  min_severity: string;
  track_sentiment: boolean;
  volume_threshold: number;
  created_at: string;
  updated_at: string;
}
