import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api/api.client'

export interface Alert {
  alert_id: string
  type: 'score_threshold' | 'new_coordination' | 'campaign_detected'
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info'
  title: string
  body: string
  account_id: string | null
  campaign_id: string | null
  created_at: string
  acknowledged_at: string | null
  dismissed_at: string | null
}

export interface AlertsResponse {
  items: Alert[]
  total: number
  page: number
  limit: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export interface AlertFilters {
  page: number
  limit: number
  severity?: string
  type?: string
  since?: string
}

function buildQueryString(params: AlertFilters): string {
  const qs = new URLSearchParams()
  qs.set('page', String(params.page))
  qs.set('limit', String(params.limit))
  if (params.severity) qs.set('severity', params.severity)
  if (params.type) qs.set('type', params.type)
  if (params.since) qs.set('since', params.since)
  return qs.toString()
}

export function useAlerts(
  params: AlertFilters,
  options?: { enabled?: boolean },
) {
  return useQuery<AlertsResponse>({
    queryKey: ['alerts', params],
    queryFn: () =>
      apiClient<AlertsResponse>(`/alerts?${buildQueryString(params)}`),
    staleTime: 15_000,
    ...options,
  })
}

export function useAcknowledgeAlert() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (alertId: string) =>
      apiClient<Alert>(`/alerts/${alertId}/acknowledge`, { method: 'POST' }),
    onMutate: async (alertId) => {
      await queryClient.cancelQueries({ queryKey: ['alerts'] })
      const previous = queryClient.getQueriesData<AlertsResponse>({
        queryKey: ['alerts'],
      })
      queryClient.setQueriesData<AlertsResponse>(
        { queryKey: ['alerts'] },
        (old) => {
          if (!old) return old
          return {
            ...old,
            items: old.items.map((a: Alert) =>
              a.alert_id === alertId
                ? { ...a, acknowledged_at: new Date().toISOString() }
                : a,
            ),
          }
        },
      )
      return { previous }
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        for (const [key, data] of context.previous) {
          queryClient.setQueryData(key, data)
        }
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] })
    },
  })
}

export function useDismissAlert() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (alertId: string) =>
      apiClient<Alert>(`/alerts/${alertId}/dismiss`, { method: 'POST' }),
    onMutate: async (alertId) => {
      await queryClient.cancelQueries({ queryKey: ['alerts'] })
      const previous = queryClient.getQueriesData<AlertsResponse>({
        queryKey: ['alerts'],
      })
      queryClient.setQueriesData<AlertsResponse>(
        { queryKey: ['alerts'] },
        (old) => {
          if (!old) return old
          return {
            ...old,
            items: old.items.filter((a: Alert) => a.alert_id !== alertId),
          }
        },
      )
      return { previous }
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        for (const [key, data] of context.previous) {
          queryClient.setQueryData(key, data)
        }
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] })
    },
  })
}
