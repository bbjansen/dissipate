/// <reference types="chrome"/>

// The MAIN world fetch interceptor (content-scripts/interceptor.js) is
// registered via chrome.scripting.registerContentScripts in service-worker.ts.
// That API injects directly into V8 and is not subject to the page's CSP.
// Nothing to do here for injection -- this script is the isolated-world bridge.

// ── Status indicator ────────────────────────────────────────────────────────
// A minimal, auto-fading status dot that appears briefly on state changes
// (batch received, sync complete, error) then fades out. No persistent UI.

const statusBar = document.createElement('div');
statusBar.id = '__dissipate_status';

const statusShadow = statusBar.attachShadow({ mode: 'closed' });
const statusStyle = document.createElement('style');
statusStyle.textContent = `
  :host {
    position: fixed;
    bottom: 12px;
    right: 12px;
    z-index: 2147483647;
    pointer-events: none;
    font-family: system-ui, -apple-system, sans-serif;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 6px;
    background: rgba(15, 15, 20, 0.9);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    color: #a1a1aa;
    font-size: 10px;
    padding: 4px 8px;
    border-radius: 12px;
    line-height: 1;
    opacity: 0;
    transition: opacity 0.3s ease;
  }
  .bar.show { opacity: 0.85; }
  .bar:hover { opacity: 1; pointer-events: auto; }
  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .dot.ok { background: #22c55e; }
  .dot.sending { background: #f59e0b; }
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
labelEl.textContent = '';

barEl.appendChild(dotEl);
barEl.appendChild(labelEl);
statusShadow.appendChild(barEl);
document.documentElement.appendChild(statusBar);

let obsTotal = 0;
let fadeTimer: ReturnType<typeof setTimeout> | null = null;

const FADE_DELAY_OK = 3000;
const FADE_DELAY_ERROR = 8000;

function showBar(): void {
  barEl.classList.add('show');
  if (fadeTimer) clearTimeout(fadeTimer);
}

function scheduleFade(delayMs: number): void {
  if (fadeTimer) clearTimeout(fadeTimer);
  fadeTimer = setTimeout(() => barEl.classList.remove('show'), delayMs);
}

function updateStatus(status: 'ok' | 'sending' | 'error', detail?: string): void {
  dotEl.className = `dot ${status}`;
  labelEl.textContent = detail ?? `${obsTotal} collected`;
  showBar();

  if (status === 'ok') {
    scheduleFade(FADE_DELAY_OK);
  } else if (status === 'error') {
    scheduleFade(FADE_DELAY_ERROR);
  }
  // 'sending' stays visible until resolved
}

// ── Isolated-world message bridge ─────────────────────────────────────────
// Receives batches posted by the MAIN world interceptor via window.postMessage,
// then forwards them to the service worker via chrome.runtime.sendMessage.

const DISSIPATE_MSG_TYPE = 'DISSIPATE_OBSERVATIONS';

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window) return;
  if (!event.data || event.data.type !== DISSIPATE_MSG_TYPE) return;

  const batch = event.data.payload;
  if (!Array.isArray(batch) || batch.length === 0) return;

  obsTotal += batch.length;
  updateStatus('sending', `+${batch.length}`);

  try {
    chrome.runtime.sendMessage(
      { type: 'OBSERVATION_BATCH', payload: batch },
      () => {
        if (chrome.runtime.lastError) {
          updateStatus('error', chrome.runtime.lastError.message ?? 'SW error');
        } else {
          updateStatus('ok', `${obsTotal} collected`);
        }
      },
    );
  } catch (err) {
    updateStatus('error', String(err));
  }
});
