/// <reference types="chrome"/>

// Generic RPC bridge: forwards dissipate:rpc messages from the dashboard
// to the extension service worker and relays responses back.
// Also handles legacy dissipate:ping for backward compat.
// Receives broadcast messages from the service worker and forwards to the page.

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window) return;
  if (!event.data || typeof event.data.type !== 'string') return;

  // Legacy ping — respond immediately
  if (event.data.type === 'dissipate:ping') {
    window.postMessage({
      type: 'dissipate:pong',
      version: '0.2.0',
      capabilities: ['rpc', 'observations', 'stats', 'settings'],
    }, '*');
    return;
  }

  // RPC call
  if (event.data.type === 'dissipate:rpc') {
    const { method, params, callId } = event.data;

    chrome.runtime.sendMessage(
      { type: 'RPC', payload: { method, params } },
      (response) => {
        window.postMessage({
          type: 'dissipate:rpc-response',
          callId,
          method,
          data: response?.data ?? null,
          error: response?.error ?? chrome.runtime.lastError?.message ?? null,
        }, '*');
      },
    );
  }
});

// Listen for broadcasts from the service worker (e.g., tier changes)
// and forward them to the dashboard page via postMessage
chrome.runtime.onMessage.addListener((message: { type: string; payload?: unknown }) => {
  if (message.type === 'BROADCAST' && message.payload) {
    window.postMessage(message.payload, '*');
  }
});
