export interface ModelUpdateDto {
  event: 'model_update';
  model_type: 'bot_scorer' | 'embedding' | 'narrative_classifier';
  version: string;
  download_url: string;
  checksum_sha256: string;
  size_bytes: number;
  changelog: string;
  mandatory: boolean;
  expires_at?: string;
}
