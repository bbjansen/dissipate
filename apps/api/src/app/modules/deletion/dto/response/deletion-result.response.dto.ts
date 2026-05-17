export class DeletionResultResponseDto {
  status: 'soft_deleted' | 'hard_deleted' | 'queued' | 'rejected';
  deletion_audit_id: string;
  estimated_completion_at?: string;
  observation_count: number;
}
