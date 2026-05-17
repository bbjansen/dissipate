export class Tier3IngestResultResponseDto {
  status: 'accepted' | 'rejected';
  event_id: string | null;
  rejection_code: string | null;
}
