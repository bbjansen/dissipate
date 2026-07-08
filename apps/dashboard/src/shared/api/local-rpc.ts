/**
 * local-rpc.ts — the dashboard→extension postMessage RPC transport.
 *
 * In the extension-first model the dashboard reads the user's own data from
 * their local extension (SQLite) rather than the server. The extension's
 * content script (`dashboard-bridge`) listens for `dissipate:rpc` messages,
 * forwards them to the service worker's RPC router, and posts back a
 * `dissipate:rpc-response`. This is the tier-0/1 "local" data source; the HTTP
 * apiClient is layered on top only as tier-2+ server enrichment.
 */

const RPC_TIMEOUT_MS = 10_000;

let callIdCounter = 0;

/**
 * Issue a single local RPC call to the extension. Rejects on the extension's
 * error, or after {@link RPC_TIMEOUT_MS} if no response arrives (e.g. the
 * extension is disabled or the service worker never woke).
 */
export function localRpc<T>(method: string, params?: Record<string, unknown>): Promise<T> {
  return new Promise((resolve, reject) => {
    const callId = `rpc-${++callIdCounter}`;

    function handler(event: MessageEvent) {
      if (event.source !== window) return;
      if (event.data?.type !== 'dissipate:rpc-response') return;
      if (event.data.callId !== callId) return;

      window.removeEventListener('message', handler);
      clearTimeout(timer);

      if (event.data.error) {
        reject(new Error(event.data.error));
      } else {
        resolve(event.data.data as T);
      }
    }

    const timer = setTimeout(() => {
      window.removeEventListener('message', handler);
      reject(new Error(`RPC timeout: ${method}`));
    }, RPC_TIMEOUT_MS);

    window.addEventListener('message', handler);
    window.postMessage({ type: 'dissipate:rpc', callId, method, params: params ?? {} }, '*');
  });
}
