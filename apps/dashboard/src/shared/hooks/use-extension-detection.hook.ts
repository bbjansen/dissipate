'use client';

import { useEffect, useRef, useState } from 'react';

export type ExtensionState = 'detecting' | 'not-installed' | 'installed';

const DETECTION_TIMEOUT_MS = 2500;
// After the initial window elapses we keep re-pinging so that a user who
// installs/enables the extension while sitting on the landing page flips to
// 'installed' without a hard reload.
const RETRY_INTERVAL_MS = 2000;

/**
 * Detects the Dissipate browser extension via the content script's
 * ping/pong postMessage handshake. Resolves to 'installed' as soon as a
 * pong arrives, or 'not-installed' after the timeout — then keeps listening
 * and re-pinging so a later install is picked up live.
 */
export function useExtensionDetection(): { state: ExtensionState; installed: boolean } {
  const [state, setState] = useState<ExtensionState>('detecting');
  const stateRef = useRef<ExtensionState>('detecting');

  useEffect(() => {
    const ping = () => window.postMessage({ type: 'dissipate:ping', version: '1.0' }, '*');

    const timeout = setTimeout(() => {
      if (stateRef.current === 'detecting') {
        stateRef.current = 'not-installed';
        setState('not-installed');
      }
    }, DETECTION_TIMEOUT_MS);

    function handleMessage(event: MessageEvent) {
      if (event.source !== window) return;
      if (event.data?.type === 'dissipate:pong' && stateRef.current !== 'installed') {
        stateRef.current = 'installed';
        setState('installed');
      }
    }

    window.addEventListener('message', handleMessage);
    ping();
    // Re-ping until we get a pong; harmless once installed (guard above).
    const retry = setInterval(() => {
      if (stateRef.current !== 'installed') ping();
    }, RETRY_INTERVAL_MS);

    return () => {
      clearTimeout(timeout);
      clearInterval(retry);
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  return { state, installed: state === 'installed' };
}
