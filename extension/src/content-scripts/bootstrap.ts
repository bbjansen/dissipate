/// <reference types="chrome"/>

// The MAIN world fetch interceptor (content-scripts/interceptor.js) is
// registered via chrome.scripting.registerContentScripts in service-worker.ts.
// That API injects directly into V8 and is not subject to the page's CSP.
// Nothing to do here for injection -- this script is the isolated-world bridge.

// ── Status indicator ────────────────────────────────────────────────────────
// A subtle, non-intrusive status bar that shows pipeline health. Replaces the
// crude green-on-black debug overlay.

const statusBar = document.createElement('div');
statusBar.id = '__dissipate_status';

const statusShadow = statusBar.attachShadow({ mode: 'closed' });
const statusStyle = document.createElement('style');
statusStyle.textContent = `
  :host {
    position: fixed;
    bottom: 8px;
    right: 8px;
    z-index: 2147483647;
    pointer-events: none;
    font-family: system-ui, -apple-system, sans-serif;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 6px;
    background: rgba(26, 26, 46, 0.85);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    color: #e0e0e0;
    font-size: 11px;
    padding: 4px 10px;
    border-radius: 6px;
    line-height: 1;
    opacity: 0.7;
    transition: opacity 0.2s;
  }
  .bar:hover { opacity: 1; }
  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .dot.ok { background: #22c55e; }
  .dot.sending { background: #facc15; }
  .dot.error { background: #ef4444; }
  .label { white-space: nowrap; }
`;
statusShadow.appendChild(statusStyle);

const barEl = document.createElement('div');
barEl.className = 'bar';

const dotEl = document.createElement('span');
dotEl.className = 'dot ok';

const labelEl = document.createElement('span');
labelEl.className = 'label';
labelEl.textContent = 'Dissipate: 0 obs';

barEl.appendChild(dotEl);
barEl.appendChild(labelEl);
statusShadow.appendChild(barEl);
document.documentElement.appendChild(statusBar);

let obsTotal = 0;
let lastStatus: 'ok' | 'sending' | 'error' = 'ok';

function updateStatus(status: 'ok' | 'sending' | 'error', detail?: string): void {
  lastStatus = status;
  dotEl.className = `dot ${status}`;
  const statusText = detail
    ? `Dissipate: ${obsTotal} obs \u00B7 ${detail}`
    : `Dissipate: ${obsTotal} obs`;
  labelEl.textContent = statusText;
}

// ── Isolated-world message bridge ─────────────────────────────────────────
// Receives batches posted by the MAIN world interceptor via window.postMessage,
// then forwards them to the service worker via chrome.runtime.sendMessage.

console.log('[DISSIPATE D5] bridge loaded');

const DISSIPATE_MSG_TYPE = 'DISSIPATE_OBSERVATIONS';

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window) return;
  if (!event.data || event.data.type !== DISSIPATE_MSG_TYPE) return;

  const batch = event.data.payload;
  if (!Array.isArray(batch) || batch.length === 0) return;

  obsTotal += batch.length;
  updateStatus('sending');

  console.log('[DISSIPATE D6] bridge received', batch.length, 'obs \u2192 sendMessage');

  try {
    chrome.runtime.sendMessage(
      { type: 'OBSERVATION_BATCH', payload: batch },
      (resp) => {
        if (chrome.runtime.lastError) {
          updateStatus('error', chrome.runtime.lastError.message ?? 'SW error');
          console.warn('[DISSIPATE D6] sendMessage error:', chrome.runtime.lastError.message);
        } else {
          const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          updateStatus('ok', `synced ${time}`);
          console.log('[DISSIPATE D6] sendMessage ack:', resp);
        }
      },
    );
  } catch (err) {
    updateStatus('error', String(err));
    console.warn('[DISSIPATE D6] sendMessage threw:', err);
  }
});
