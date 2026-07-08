/// <reference types="chrome"/>

// Generic RPC bridge: forwards dissipate:rpc messages from the dashboard
// to the extension service worker and relays responses back.
// Also handles legacy dissipate:ping for backward compat and the
// dissipate:request-data probe from the home "personal threat" card.
// Listens for KV namespace changes to push updates to the dashboard page.

import { broadcastStore } from '../../storage/kv/namespaces/notifications.kv';

// Shape of the messaging router's reply (see src/messaging/router.ts).
type RouterReply =
  | { ok: true; value: unknown }
  | { ok: false; error?: { code?: string; message?: string } }
  | undefined
  | null;

/** Extracts the data payload from a router reply, or null when it failed. */
function replyData(reply: RouterReply): unknown {
  return reply && reply.ok ? reply.value : null;
}

/** Extracts a human-readable error from a router reply / runtime error. */
function replyError(reply: RouterReply): string | null {
  const lastError = chrome.runtime.lastError?.message ?? null;
  if (lastError) return lastError;
  if (reply && reply.ok === false) return reply.error?.message ?? 'RPC failed';
  return null;
}

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window) return;
  if (!event.data || typeof event.data.type !== 'string') return;

  // Legacy ping — respond immediately
  if (event.data.type === 'dissipate:ping') {
    window.postMessage(
      {
        type: 'dissipate:pong',
        version: '0.2.0',
        capabilities: ['rpc', 'observations', 'stats', 'settings'],
      },
      '*'
    );
    return;
  }

  // Personal-dashboard data probe (home threat card). Resolve via the RPC
  // method map and answer with a dissipate:personal-data message.
  if (event.data.type === 'dissipate:request-data' && event.data.scope === 'personal-dashboard') {
    chrome.runtime.sendMessage(
      { type: 'RPC', payload: { method: 'getPersonalData', params: {} } },
      (reply: RouterReply) => {
        window.postMessage({ type: 'dissipate:personal-data', payload: replyData(reply) }, '*');
      }
    );
    return;
  }

  // RPC call
  if (event.data.type === 'dissipate:rpc') {
    const { method, params, callId } = event.data;

    chrome.runtime.sendMessage(
      { type: 'RPC', payload: { method, params } },
      (reply: RouterReply) => {
        window.postMessage(
          {
            type: 'dissipate:rpc-response',
            callId,
            method,
            data: replyData(reply),
            error: replyError(reply),
          },
          '*'
        );
      }
    );
  }
});

// Listen for broadcast signals via the typed KV namespace.
// The service worker writes to broadcastStore when tier changes, shield alerts, etc.
broadcastStore.onChange((next) => {
  if (next !== null) {
    window.postMessage(next, '*');
  }
});
