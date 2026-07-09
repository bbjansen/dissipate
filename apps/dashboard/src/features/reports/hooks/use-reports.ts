import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/api.client';

export interface ReportSchedule {
  id: string;
  name: string;
  template: string;
  schedule: string;
  enabled: boolean;
  last_run_at: string | null;
  next_run_at: string | null;
  created_by: string | null;
  filters: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface GeneratedReport {
  id: string;
  schedule_id: string | null;
  template: string;
  title: string;
  html_content?: string;
  metadata: Record<string, unknown>;
  generated_by: string | null;
  created_at: string;
}

export interface GeneratedReportsResponse {
  items: GeneratedReport[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface CreateScheduleData {
  name: string;
  template: string;
  schedule: string;
  enabled?: boolean;
  filters?: Record<string, unknown>;
}

export interface UpdateScheduleData {
  name?: string;
  template?: string;
  schedule?: string;
  enabled?: boolean;
  filters?: Record<string, unknown>;
}

export function useSchedules() {
  return useQuery<ReportSchedule[]>({
    queryKey: ['reports', 'schedules'],
    queryFn: () => apiClient<ReportSchedule[]>('/reports/schedules'),
    staleTime: 30_000,
  });
}

export function useCreateSchedule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateScheduleData) =>
      apiClient<ReportSchedule>('/reports/schedules', {
        method: 'POST',
        body: data,
      }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['reports', 'schedules'] });
    },
  });
}

export function useUpdateSchedule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateScheduleData }) =>
      apiClient<ReportSchedule>(`/reports/schedules/${id}`, {
        method: 'PUT',
        body: data,
      }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['reports', 'schedules'] });
    },
  });
}

export function useDeleteSchedule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiClient<{ deleted: boolean }>(`/reports/schedules/${id}`, {
        method: 'DELETE',
      }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['reports', 'schedules'] });
    },
  });
}

export interface GenerateReportParams {
  days?: number;
  limit?: number;
}

export interface GenerateReportData {
  type: string;
  params?: GenerateReportParams;
}

export interface GeneratedReportSummary {
  id: string;
  type: string;
  title: string;
  summary: string;
  created_at: string;
}

/**
 * Triggers server-side generation of one of the aggregation report types
 * (threat-intel-brief, entity-network, demographic-analysis, network-analysis,
 * compliance-audit). On success the generated-reports list is invalidated so
 * the new report appears in the library.
 */
export function useGenerateReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: GenerateReportData) =>
      apiClient<GeneratedReportSummary>('/reports/generate', {
        method: 'POST',
        body: data,
      }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['reports', 'generated'] });
    },
  });
}

export function useGeneratedReports(params: { page: number; limit: number }) {
  const qs = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit),
  }).toString();

  return useQuery<GeneratedReportsResponse>({
    queryKey: ['reports', 'generated', params],
    queryFn: () => apiClient<GeneratedReportsResponse>(`/reports/generated?${qs}`),
    staleTime: 30_000,
  });
}

export function useGeneratedReport(id: string | null) {
  return useQuery<GeneratedReport>({
    queryKey: ['reports', 'generated', id],
    queryFn: () => apiClient<GeneratedReport>(`/reports/generated/${id}`),
    enabled: !!id,
    staleTime: 60_000,
  });
}
