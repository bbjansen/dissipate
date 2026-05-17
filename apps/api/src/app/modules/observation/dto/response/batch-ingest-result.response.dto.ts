export class ObservationResultDto {
  index: number;
  status: 'accepted' | 'duplicate' | 'rejected';
  observation_id: string | null;
  rejection_code: string | null;
}

export class BatchIngestResultResponseDto {
  results: ObservationResultDto[];
  total: number;
  accepted: number;
  duplicates: number;
  rejected: number;
  processing_id: string;
}
