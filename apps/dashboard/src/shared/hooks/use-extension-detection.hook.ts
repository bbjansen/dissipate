'use client';

import { useEffect, useRef, useState } from 'react';

export type ExtensionState = 'detecting' | 'not-installed' | 'installed';

const DETECTION_TIMEOUT_MS = 2500;

/**
 * Detects the Dissipate browser extension via the content script's
 * ping/pong postMessage handshake. Resolves to 'installed' as soon as a
 * pong arrives, or 'not-installed' after the timeout.
 */
export function useExtensionDetection(): { state: ExtensionState; installed: boolean } {
  const [state, setState] = useState<ExtensionState>('detecting');
  const stateRef = useRef<ExtensionState>('detecting');

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (stateRef.current === 'detecting') setState('not-installed');
    }, DETECTION_TIMEOUT_MS);

    function handleMessage(event: MessageEvent) {
      if (event.source !== window) return;
      if (event.data?.type === 'dissipate:pong') {
        stateRef.current = 'installed';
        setState('installed');
      }
    }

    window.addEventListener('message', handleMessage);
    window.postMessage({ type: 'dissipate:ping', version: '1.0' }, '*');

    return () => {
      clearTimeout(timeout);
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  return { state, installed: state === 'installed' };
}
