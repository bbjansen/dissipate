import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

const STALE_TIMES: Record<string, number> = {
  getStats: 10_000, // 10s
  getObservations: 15_000, // 15s
  getAccounts: 30_000, // 30s
  getNarratives: 30_000,
  getCoActionAlerts: 15_000,
  getAuditStats: 10_000, // 10s — Shield Insights real-time
  getSettings: 60_000, // 1min
  getSourceBreakdown: 30_000,
};

let callIdCounter = 0;

function rpc<T>(method: string, params?: Record<string, unknown>): Promise<T> {
  return new Promise((resolve, reject) => {
    const callId = `rpc-${++callIdCounter}`;

    function handler(event: MessageEvent) {
      if (event.source !== window) return;
      if (event.data?.type !== 'dissipate:rpc-response') return;
      if (event.data.callId !== callId) return;

      window.removeEventListener('message', handler);

      if (event.data.error) {
        reject(new Error(event.data.error));
      } else {
        resolve(event.data.data as T);
      }
    }

    window.addEventListener('message', handler);

    // Timeout after 10 seconds — extension service worker can take longer when waking from idle
    setTimeout(() => {
      window.removeEventListener('message', handler);
      reject(new Error(`RPC timeout: ${method}`));
    }, 10_000);

    window.postMessage(
      {
        type: 'dissipate:rpc',
        callId,
        method,
        params: params ?? {},
      },
      '*'
    );
  });
}

export function useShieldRpc<T = unknown>(
  method: string,
  params?: Record<string, unknown>,
  options?: { enabled?: boolean }
) {
  return useQuery<T>({
    queryKey: ['shield', method, params],
    queryFn: () => rpc<T>(method, params),
    staleTime: STALE_TIMES[method] ?? 15_000,
    retry: false,
    enabled: options?.enabled ?? true,
  });
}

export function useShieldMutation<T = unknown>(method: string) {
  const queryClient = useQueryClient();

  return useMutation<T, Error, Record<string, unknown>>({
    mutationFn: (params) => rpc<T>(method, params),
    onSuccess: () => {
      // Invalidate settings queries after mutation
      queryClient.invalidateQueries({ queryKey: ['shield', 'getSettings'] });
    },
  });
}

/**
 * Hook that listens for extension broadcast events (e.g., tier changes)
 * and invalidates all Shield queries so panels re-render immediately.
 */
export function useShieldBroadcastListener() {
  const queryClient = useQueryClient();

  useEffect(() => {
    function handler(event: MessageEvent) {
      if (event.source !== window) return;
      if (event.data?.type === 'dissipate:tier-changed') {
        // Invalidate all shield queries — panels will re-fetch and TierGate will re-evaluate
        queryClient.invalidateQueries({ queryKey: ['shield'] });
      }
    }

    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [queryClient]);
}

export { rpc as shieldRpc };
