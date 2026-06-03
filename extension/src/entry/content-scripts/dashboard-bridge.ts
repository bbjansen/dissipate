/// <reference types="chrome"/>
/* eslint-disable no-restricted-syntax -- content script isolated world; KV namespace layer not available here */

// Generic RPC bridge: forwards dissipate:rpc messages from the dashboard
// to the extension service worker and relays responses back.
// Also handles legacy dissipate:ping for backward compat.
// Listens for chrome.storage changes to push updates to the dashboard page.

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

// Listen for broadcast signals via chrome.storage.onChanged
// The service worker writes to dissipate_broadcast when tier changes etc.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes['dissipate_broadcast']?.newValue) {
    window.postMessage(changes['dissipate_broadcast'].newValue, '*');
  }
});
