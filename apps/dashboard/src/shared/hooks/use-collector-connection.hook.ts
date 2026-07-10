'use client';

import { useEffect, useRef, useState } from 'react';
import { localRpc } from '@/shared/api/local-rpc';
import { BASE_URL } from '@/shared/api/api.client';
import { useExtensionDetection } from './use-extension-detection.hook';

/**
 * The extension-as-login connection state, from the dashboard's point of view.
 *
 *   'detecting'    — still looking for the extension
 *   'no-extension' — extension not installed/enabled
 *   'connecting'   — pushing config / enrolling
 *   'connected'    — the extension is enrolled and we hold its collector identity
 *   'error'        — the handshake failed
 */
export type CollectorConnectionStatus =
  | 'detecting'
  | 'no-extension'
  | 'connecting'
  | 'connected'
  | 'error';

export interface CollectorIdentity {
  collectorId: string | null;
  enrolled: boolean;
  tier: number;
  apiBaseUrl: string;
}

export interface CollectorConnection {
  status: CollectorConnectionStatus;
  identity: CollectorIdentity | null;
  error: string | null;
}

type HandshakeStatus = 'idle' | 'connected' | 'error';

/**
 * Drives the website→extension handshake: the dashboard authenticates *through*
 * the extension. Once the extension is detected we push the API base the
 * dashboard itself is using (so the extension enrolls against the same backend
 * — this is what makes the extension "just work" after a reinstall instead of
 * pointing at a dead default), then read back the pseudonymous collector
 * identity. Runs the push exactly once per detected extension.
 */
export function useCollectorConnection(): CollectorConnection {
  const { state: extensionState } = useExtensionDetection();
  const [handshake, setHandshake] = useState<{
    status: HandshakeStatus;
    identity: CollectorIdentity | null;
    error: string | null;
  }>({ status: 'idle', identity: null, error: null });
  const handshakeStarted = useRef(false);

  useEffect(() => {
    if (extensionState !== 'installed' || handshakeStarted.current) return;
    handshakeStarted.current = true;

    let cancelled = false;
    void (async () => {
      try {
        // Push the API base the dashboard uses, then read the enrolled identity.
        await localRpc('setApiBaseUrl', { url: BASE_URL });
        const id = await localRpc<CollectorIdentity>('getCollectorIdentity');
        if (cancelled) return;
        const connected = id.enrolled && id.collectorId != null;
        setHandshake({
          status: connected ? 'connected' : 'error',
          identity: id,
          error: connected ? null : 'Extension detected but not enrolled yet',
        });
      } catch (err) {
        if (cancelled) return;
        setHandshake({
          status: 'error',
          identity: null,
          error: err instanceof Error ? err.message : 'Handshake failed',
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [extensionState]);

  // Derive the exposed status from detection + handshake progress (no effectful
  // setState for the synchronous cases).
  let status: CollectorConnectionStatus;
  if (extensionState === 'detecting') status = 'detecting';
  else if (extensionState === 'not-installed') status = 'no-extension';
  else if (handshake.status === 'idle') status = 'connecting';
  else status = handshake.status;

  return { status, identity: handshake.identity, error: handshake.error };
}
