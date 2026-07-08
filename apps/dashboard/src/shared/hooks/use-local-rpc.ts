import { useQuery, useMutation, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import { localRpc } from '@/shared/api/local-rpc';
import { useAuthStore } from '@/shared/stores/auth.store';

/** Default tier while the extension `getSettings` call is in flight — local-only. */
const DEFAULT_TIER = 1;
/** Server enrichment is a tier-2+ (opt-in) capability. */
const MIN_SERVER_TIER = 2;

const STALE_TIMES: Record<string, number> = {
  getStats: 10_000,
  getObservations: 15_000,
  getAccounts: 30_000,
  getNarratives: 30_000,
  getCoActionAlerts: 15_000,
  getAuditStats: 10_000,
  getSettings: 60_000,
  getSourceBreakdown: 30_000,
  getPersonalData: 10_000,
};

/** Read a value from the local extension via the postMessage RPC bridge. */
export function useLocalRpc<T = unknown>(
  method: string,
  params?: Record<string, unknown>,
  options?: { enabled?: boolean }
) {
  return useQuery<T>({
    queryKey: ['local-rpc', method, params ?? {}],
    queryFn: () => localRpc<T>(method, params),
    staleTime: STALE_TIMES[method] ?? 15_000,
    retry: false,
    enabled: options?.enabled ?? true,
  });
}

/** Persist a preference change back to the local extension. */
export function useLocalRpcMutation<T = unknown>(method: string, invalidateMethods: string[] = []) {
  const queryClient = useQueryClient();
  return useMutation<T, Error, Record<string, unknown>>({
    mutationFn: (params) => localRpc<T>(method, params),
    onSuccess: () => {
      for (const m of invalidateMethods) {
        queryClient.invalidateQueries({ queryKey: ['local-rpc', m] });
      }
    },
  });
}

interface LocalSettings {
  tier: number;
}

/**
 * The user's current entitlement tier, read from the extension (the
 * authoritative source in the extension-first model). Falls back to tier 1
 * (local-only) while detecting or if the extension can't be reached.
 */
export function useCollectorTier(): number {
  const { data } = useLocalRpc<LocalSettings>('getSettings');
  return data?.tier ?? DEFAULT_TIER;
}

/**
 * Whether the user has connected an account (a server JWT is present), which
 * is required to reach the server-side enrichment endpoints. X connect is an
 * optional upsell, so this is frequently false.
 */
export function useHasServerAuth(): boolean {
  return useAuthStore((s) => s.isAuthenticated);
}

export interface DualSourceResult<TMerged> {
  data: TMerged | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  /** 'enriched' when tier-2+ server data was merged in, else 'local'. */
  source: 'local' | 'enriched';
  /** True when the user could unlock server enrichment (tier + connected). */
  canEnrich: boolean;
  /** True when the tier is high enough but no account is connected yet. */
  needsConnect: boolean;
  tier: number;
  /** Timestamp (ms) of the last successful local read — for "updated Xs ago". */
  dataUpdatedAt: number;
  refetch: () => void;
}

/**
 * The core extension-first data pattern: a LOCAL read (always, from the
 * extension) optionally enriched by a SERVER read (tier-2+ and connected).
 *
 * - `localMethod` is an RPC method on the extension (tier-0/1 base).
 * - `server` is the tier-2+ enrichment query; it is only issued when the user
 *   is on a high enough tier AND has connected an account.
 * - `merge` combines the two into the shape panels consume. It always receives
 *   the local base; `server` is `undefined` until (and unless) enrichment runs.
 */
export function useDualSource<TLocal, TServer, TMerged>(cfg: {
  localMethod: string;
  localParams?: Record<string, unknown>;
  server: Pick<UseQueryOptions<TServer, Error>, 'queryKey' | 'queryFn'>;
  merge: (local: TLocal | undefined, server: TServer | undefined) => TMerged;
  minServerTier?: number;
  enabled?: boolean;
}): DualSourceResult<TMerged> {
  const tier = useCollectorTier();
  const hasAuth = useHasServerAuth();
  const enabled = cfg.enabled ?? true;
  const minTier = cfg.minServerTier ?? MIN_SERVER_TIER;

  const tierOk = tier >= minTier;
  const canEnrich = tierOk && hasAuth;

  const local = useLocalRpc<TLocal>(cfg.localMethod, cfg.localParams, { enabled });

  const server = useQuery<TServer, Error>({
    queryKey: cfg.server.queryKey,
    queryFn: cfg.server.queryFn,
    enabled: enabled && canEnrich,
    retry: false,
    staleTime: 30_000,
  });

  const serverData = canEnrich ? server.data : undefined;
  const data = cfg.merge(local.data, serverData);
  const source: 'local' | 'enriched' = serverData !== undefined ? 'enriched' : 'local';

  return {
    data,
    // Server failure never blocks — local is the source of truth.
    isLoading: local.isLoading || (canEnrich && server.isLoading),
    isError: local.isError,
    error: local.error,
    source,
    canEnrich,
    needsConnect: tierOk && !hasAuth,
    tier,
    dataUpdatedAt: source === 'enriched' ? server.dataUpdatedAt : local.dataUpdatedAt,
    refetch: () => {
      local.refetch();
      if (canEnrich) server.refetch();
    },
  };
}
