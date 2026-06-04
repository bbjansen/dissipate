/**
 * Auto-fading status dot for the X feed content script.
 *
 * Lives in the document root via a closed Shadow DOM so the host page's CSS
 * cannot reach it. Exposes a single updateStatus() entry point that callers
 * use after each observation batch is forwarded to the service worker.
 */

const FADE_DELAY_OK = 3000;
const FADE_DELAY_ERROR = 8000;

const STATUS_BAR_STYLES = `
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

const statusBar = document.createElement('div');
statusBar.id = '__dissipate_status';

const statusShadow = statusBar.attachShadow({ mode: 'closed' });
const statusStyle = document.createElement('style');
statusStyle.textContent = STATUS_BAR_STYLES;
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

let fadeTimer: ReturnType<typeof setTimeout> | null = null;

function showBar(): void {
  barEl.classList.add('show');
  if (fadeTimer) clearTimeout(fadeTimer);
}

function scheduleFade(delayMs: number): void {
  if (fadeTimer) clearTimeout(fadeTimer);
  fadeTimer = setTimeout(() => barEl.classList.remove('show'), delayMs);
}

export function updateStatus(
  status: 'ok' | 'sending' | 'error',
  detail: string | undefined,
  fallbackTotal: number
): void {
  dotEl.className = `dot ${status}`;
  labelEl.textContent = detail ?? `${fallbackTotal} collected`;
  showBar();

  if (status === 'ok') {
    scheduleFade(FADE_DELAY_OK);
  } else if (status === 'error') {
    scheduleFade(FADE_DELAY_ERROR);
  }
  // 'sending' stays visible until resolved
}
